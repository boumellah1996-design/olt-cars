import fs from "fs";
import path from "path";
import { busyPeriodsFor, conflictsWith } from "./availability";
import { initialState } from "./data";
import { hasRemoteStore, readRemoteValue, writeRemoteValue } from "./upstash";
import type { Reservation } from "./types";

type OpsFile = { reservations: Reservation[]; deletedIds?: string[] };

const FILE = path.join(process.cwd(), "data", "ops.json");
const REMOTE_KEY = "olt:reservations:v1";
let memory: OpsFile | null = null;

function onVercel() {
  return Boolean(process.env.VERCEL);
}

function seed(): OpsFile {
  return { reservations: initialState.reservations.map((item) => ({ ...item })) };
}

function readLocal(): OpsFile | null {
  try {
    const raw = fs.readFileSync(FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<OpsFile>;
    if (Array.isArray(parsed.reservations)) {
      return { reservations: parsed.reservations, deletedIds: Array.isArray(parsed.deletedIds) ? parsed.deletedIds : [] };
    }
  } catch {
    // No local file yet.
  }
  return null;
}

// Upstash is the shared copy across all visitors and server instances; local copies are fallbacks.
async function loadFile(): Promise<OpsFile> {
  const remote = await readRemoteValue<OpsFile>(REMOTE_KEY);
  if (remote && Array.isArray(remote.reservations)) {
    memory = { reservations: remote.reservations, deletedIds: Array.isArray(remote.deletedIds) ? remote.deletedIds : [] };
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
  // On Vercel, Upstash is required — otherwise the booking dies with the serverless instance.
  if (onVercel() && !hasRemoteStore()) {
    throw new Error("UPSTASH_REQUIRED");
  }
  if (hasRemoteStore()) {
    const ok = await writeRemoteValue(REMOTE_KEY, data);
    if (!ok) throw new Error("UPSTASH_WRITE_FAILED");
  }
}

export async function listReservations() {
  return (await loadFile()).reservations;
}

export async function listDeletedReservationIds() {
  return (await loadFile()).deletedIds ?? [];
}

function isDeleted(current: OpsFile, id: string) {
  return (current.deletedIds ?? []).includes(id);
}

// Stores a new reservation only if the car is free for those dates. Returns null on a clash.
export async function createReservationIfFree(reservation: Reservation) {
  const current = await loadFile();
  const others = current.reservations.filter((item) => item.id !== reservation.id);
  const busy = busyPeriodsFor(reservation.vehicleId, others, []);
  if (conflictsWith(reservation.startAt, reservation.endAt, busy)) return null;
  await writeFile({ ...current, reservations: [reservation, ...others] });
  return reservation;
}

// Deleted ids are refused so a stale copy in another browser cannot bring a reservation back.
export async function upsertReservation(reservation: Reservation) {
  const current = await loadFile();
  if (isDeleted(current, reservation.id)) return null;
  const reservations = [reservation, ...current.reservations.filter((item) => item.id !== reservation.id)];
  await writeFile({ ...current, reservations });
  return reservation;
}

export async function patchReservation(id: string, patch: Partial<Reservation>) {
  const current = await loadFile();
  const existing = current.reservations.find((item) => item.id === id);
  if (!existing) return null;
  const next = { ...existing, ...patch, id };
  await writeFile({
    ...current,
    reservations: current.reservations.map((item) => (item.id === id ? next : item)),
  });
  return next;
}

export async function deleteReservation(id: string) {
  const current = await loadFile();
  const deletedIds = Array.from(new Set([...(current.deletedIds ?? []), id]));
  await writeFile({ reservations: current.reservations.filter((item) => item.id !== id), deletedIds });
}
