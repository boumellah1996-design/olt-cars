import fs from "fs";
import path from "path";
import { busyPeriodsFor, conflictsWith } from "./availability";
import { initialState } from "./data";
import { readRemoteValue, writeRemoteValue } from "./upstash";
import type { Reservation } from "./types";

type OpsFile = { reservations: Reservation[] };

const FILE = path.join(process.cwd(), "data", "ops.json");
const REMOTE_KEY = "olt:reservations:v1";
let memory: OpsFile | null = null;

function seed(): OpsFile {
  return { reservations: initialState.reservations.map((item) => ({ ...item })) };
}

function readLocal(): OpsFile | null {
  try {
    const raw = fs.readFileSync(FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<OpsFile>;
    if (Array.isArray(parsed.reservations)) return { reservations: parsed.reservations };
  } catch {
    // No local file yet.
  }
  return null;
}

// Upstash is the shared copy across all visitors and server instances; local copies are fallbacks.
async function loadFile(): Promise<OpsFile> {
  const remote = await readRemoteValue<OpsFile>(REMOTE_KEY);
  if (remote && Array.isArray(remote.reservations)) {
    memory = { reservations: remote.reservations };
    return memory;
  }
  if (memory) return memory;
  memory = readLocal() ?? seed();
  return memory;
}

async function writeFile(data: OpsFile) {
  memory = data;
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(data, null, 2), "utf8");
  } catch {
    // Read-only hosts keep the remote and in-memory copies.
  }
  await writeRemoteValue(REMOTE_KEY, data);
}

export async function listReservations() {
  return (await loadFile()).reservations;
}

// Stores a new reservation only if the car is free for those dates. Returns null on a clash.
export async function createReservationIfFree(reservation: Reservation) {
  const current = await loadFile();
  const others = current.reservations.filter((item) => item.id !== reservation.id);
  const busy = busyPeriodsFor(reservation.vehicleId, others, []);
  if (conflictsWith(reservation.startAt, reservation.endAt, busy)) return null;
  await writeFile({ reservations: [reservation, ...others] });
  return reservation;
}

export async function upsertReservation(reservation: Reservation) {
  const current = await loadFile();
  const reservations = [reservation, ...current.reservations.filter((item) => item.id !== reservation.id)];
  await writeFile({ reservations });
  return reservation;
}

export async function patchReservation(id: string, patch: Partial<Reservation>) {
  const current = await loadFile();
  const existing = current.reservations.find((item) => item.id === id);
  if (!existing) return null;
  const next = { ...existing, ...patch, id };
  await writeFile({
    reservations: current.reservations.map((item) => (item.id === id ? next : item)),
  });
  return next;
}
