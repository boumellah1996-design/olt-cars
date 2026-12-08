import fs from "fs";
import path from "path";
import { busyPeriodsFor, conflictsWith } from "./availability";
import { initialState } from "./data";
import { hasRemoteStore, readRemoteEntry, writeRemoteValueDetailed } from "./upstash";
import type { Reservation } from "./types";

type OpsFile = { reservations: Reservation[]; deletedIds?: string[]; revision?: number };

const FILE = path.join(process.cwd(), "data", "ops.json");
const REMOTE_KEY = "olt:reservations:v1";
let memory: OpsFile | null = null;

function onVercel() {
  return Boolean(process.env.VERCEL);
}

function seed(): OpsFile {
  return { reservations: initialState.reservations.map((item) => ({ ...item })), deletedIds: [], revision: 1 };
}

function emptyRemote(): OpsFile {
  return { reservations: [], deletedIds: [], revision: 0 };
}

function readLocal(): OpsFile | null {
  try {
    const raw = fs.readFileSync(FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<OpsFile>;
    if (Array.isArray(parsed.reservations)) {
      return normalize(parsed as OpsFile);
    }
  } catch {
    // No local file yet.
  }
  return null;
}

function dedupeReservations(list: Reservation[]) {
  const byId = new Map<string, Reservation>();
  for (const item of list) {
    if (!item?.id) continue;
    byId.set(item.id, item);
  }
  return Array.from(byId.values()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

function allocateCode(preferred: string, existing: Reservation[]) {
  const codes = new Set(existing.map((item) => item.code).filter(Boolean));
  if (preferred && !codes.has(preferred)) return preferred;
  const year = new Date().getFullYear();
  const nums = existing
    .map((item) => Number(String(item.code || "").split("-").pop()))
    .filter((n) => Number.isFinite(n));
  let next = (Math.max(0, ...nums) || 0) + 1;
  let code = `OLT-RES-${year}-${String(next).padStart(6, "0")}`;
  while (codes.has(code)) {
    next += 1;
    code = `OLT-RES-${year}-${String(next).padStart(6, "0")}`;
  }
  return code;
}

function normalize(file: Partial<OpsFile>): OpsFile {
  return {
    reservations: dedupeReservations(Array.isArray(file.reservations) ? file.reservations : []),
    deletedIds: Array.isArray(file.deletedIds) ? file.deletedIds : [],
    revision: Number(file.revision) || 0,
  };
}

async function loadRemote(): Promise<RemoteLoad> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const entry = await readRemoteEntry<OpsFile>(REMOTE_KEY);
    if (entry.status === "ok") {
      // Accept objects that at least look like our store shape.
      if (Array.isArray(entry.value?.reservations)) return { status: "ok", value: normalize(entry.value) };
      return { status: "ok", value: emptyRemote() };
    }
    if (entry.status === "missing") return { status: "missing" };
    await new Promise((resolve) => setTimeout(resolve, 80 * (attempt + 1)));
  }
  return { status: "error" };
}

type RemoteLoad =
  | { status: "ok"; value: OpsFile }
  | { status: "missing" }
  | { status: "error" };

async function loadFile(mode: "read" | "write" = "read"): Promise<OpsFile> {
  if (hasRemoteStore()) {
    const remote = await loadRemote();
    if (remote.status === "ok") {
      memory = remote.value;
      return memory;
    }
    if (remote.status === "missing") {
      memory = emptyRemote();
      return memory;
    }
    // Transient Redis error: keep going for writes with memory/empty so bookings are not blocked.
    if (mode === "write") {
      if (memory) return memory;
      memory = emptyRemote();
      return memory;
    }
  }

  if (memory) return memory;
  memory = normalize(readLocal() ?? seed());
  return memory;
}

async function writeFile(data: OpsFile) {
  const payload = normalize({
    ...data,
    revision: (Number(data.revision) || 0) + 1,
  });
  memory = payload;
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(payload, null, 2), "utf8");
  } catch {
    // Read-only hosts keep the remote and in-memory copies.
  }
  if (onVercel() && !hasRemoteStore()) {
    throw new Error("UPSTASH_REQUIRED");
  }
  if (hasRemoteStore()) {
    const written = await writeRemoteValueDetailed(REMOTE_KEY, payload);
    if (!written.ok) throw new Error(`UPSTASH_WRITE_FAILED:${written.detail || "unknown"}`);
  }
  return payload;
}

export async function listReservations() {
  return (await loadFile("read")).reservations;
}

export async function listDeletedReservationIds() {
  return (await loadFile("read")).deletedIds ?? [];
}

function isDeleted(current: OpsFile, id: string) {
  return (current.deletedIds ?? []).includes(id);
}

export async function createReservationIfFree(reservation: Reservation) {
  const current = await loadFile("write");
  const others = current.reservations.filter((item) => item.id !== reservation.id);
  const busy = busyPeriodsFor(reservation.vehicleId, others, []);
  if (conflictsWith(reservation.startAt, reservation.endAt, busy)) return null;
  const saved: Reservation = {
    ...reservation,
    code: allocateCode(reservation.code, others),
  };
  await writeFile({ ...current, reservations: [saved, ...others] });
  return saved;
}

export async function upsertReservation(reservation: Reservation) {
  const current = await loadFile("write");
  if (isDeleted(current, reservation.id)) return null;
  const others = current.reservations.filter((item) => item.id !== reservation.id);
  const next = { ...reservation, code: allocateCode(reservation.code, others) };
  await writeFile({ ...current, reservations: [next, ...others] });
  return next;
}

export async function patchReservation(id: string, patch: Partial<Reservation>) {
  const current = await loadFile("write");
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
  const current = await loadFile("write");
  const deletedIds = Array.from(new Set([...(current.deletedIds ?? []), id]));
  await writeFile({
    reservations: current.reservations.filter((item) => item.id !== id),
    deletedIds,
    revision: current.revision,
  });
}
