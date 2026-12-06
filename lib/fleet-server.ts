import fs from "fs";
import path from "path";
import { initialState } from "./data";
import { hasRemoteFleetStore, readRemoteFleet, writeRemoteFleet } from "./fleet-remote";
import type { Vehicle } from "./types";

export type FleetFile = {
  vehicles: Vehicle[];
  deletedIds: string[];
  initialized: boolean;
  updatedAt: string;
  revision: number;
};

const FILE = path.join(process.cwd(), "data", "vehicles.json");
const TMP_FILE = path.join("/tmp", "olt-vehicles.json");

type GlobalFleet = typeof globalThis & { __oltFleetMemory?: FleetFile };

function globalMemory() {
  return globalThis as GlobalFleet;
}

function uniqueIds(ids: string[]) {
  return Array.from(new Set(ids.filter(Boolean)));
}

function seedVehicles() {
  return initialState.vehicles.map((item) => ({ ...item }));
}

function emptyFleet(): FleetFile {
  return {
    vehicles: [],
    deletedIds: [],
    initialized: false,
    updatedAt: new Date(0).toISOString(),
    revision: 0,
  };
}

function normalizeFleet(input: Partial<FleetFile> | null | undefined): FleetFile {
  const deletedIds = uniqueIds(Array.isArray(input?.deletedIds) ? input!.deletedIds! : []);
  const deleted = new Set(deletedIds);
  const hasVehicles = Array.isArray(input?.vehicles);
  const initialized = Boolean(input?.initialized) || hasVehicles || deletedIds.length > 0;
  const revision = Number(input?.revision) || 0;
  const updatedAt = typeof input?.updatedAt === "string" ? input.updatedAt : new Date(0).toISOString();

  if (!initialized) {
    return {
      vehicles: seedVehicles().filter((item) => !deleted.has(item.id)),
      deletedIds,
      initialized: false,
      updatedAt,
      revision,
    };
  }

  return {
    vehicles: (hasVehicles ? input!.vehicles! : [])
      .filter((item) => item && typeof item.id === "string" && !deleted.has(item.id))
      .map((item) => ({ ...item })),
    deletedIds,
    initialized: true,
    updatedAt,
    revision,
  };
}

function readLocalFile(filePath: string): FleetFile | null {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<FleetFile> | Vehicle[];
    if (Array.isArray(parsed)) {
      return normalizeFleet({ vehicles: parsed, deletedIds: [], initialized: true });
    }
    return normalizeFleet(parsed as Partial<FleetFile>);
  } catch {
    return null;
  }
}

function writeLocalFile(filePath: string, data: FleetFile) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
    return true;
  } catch {
    return false;
  }
}

function pickFreshest(candidates: Array<FleetFile | null | undefined>): FleetFile {
  const list = candidates.filter(Boolean) as FleetFile[];
  if (!list.length) return emptyFleet();
  return list.reduce((best, item) => {
    if (item.revision !== best.revision) return item.revision > best.revision ? item : best;
    return item.updatedAt > best.updatedAt ? item : best;
  });
}

async function loadFleet(): Promise<FleetFile> {
  const g = globalMemory();
  const remote = await readRemoteFleet();
  const disk = readLocalFile(FILE);
  const tmp = readLocalFile(TMP_FILE);
  const freshest = pickFreshest([g.__oltFleetMemory, remote, disk, tmp]);
  g.__oltFleetMemory = freshest.initialized ? freshest : normalizeFleet(freshest);
  return g.__oltFleetMemory;
}

async function persistFleet(data: FleetFile): Promise<FleetFile> {
  const next = normalizeFleet({
    ...data,
    initialized: true,
    updatedAt: new Date().toISOString(),
    revision: Math.max(1, Number(data.revision) || 0),
  });
  globalMemory().__oltFleetMemory = next;
  writeLocalFile(FILE, next);
  writeLocalFile(TMP_FILE, next);
  await writeRemoteFleet(next);
  return next;
}

export async function getFleetSnapshot(): Promise<FleetFile> {
  const current = await loadFleet();
  if (!current.initialized) {
    return {
      vehicles: seedVehicles().filter((item) => !new Set(current.deletedIds).has(item.id)),
      deletedIds: current.deletedIds,
      initialized: false,
      updatedAt: current.updatedAt,
      revision: current.revision,
    };
  }
  return current;
}

export async function listVehicles() {
  return (await getFleetSnapshot()).vehicles;
}

export async function listDeletedIds() {
  return (await getFleetSnapshot()).deletedIds;
}

export async function replaceVehicles(vehicles: Vehicle[], deletedIds?: string[], revision?: number) {
  const current = await loadFleet();
  const nextDeleted = uniqueIds(deletedIds ?? current.deletedIds);
  const deleted = new Set(nextDeleted);
  let nextVehicles = vehicles.filter((item) => item?.id && !deleted.has(item.id));
  if (!nextVehicles.length) {
    const kept = current.vehicles.filter((item) => item?.id && !deleted.has(item.id));
    if (kept.length) nextVehicles = kept;
  }
  const nextRevision = Math.max((Number(revision) || 0) + 1, (current.revision || 0) + 1);
  return persistFleet({
    vehicles: nextVehicles,
    deletedIds: nextDeleted,
    initialized: true,
    updatedAt: new Date().toISOString(),
    revision: nextRevision,
  });
}

export async function deleteVehicle(id: string) {
  const current = await getFleetSnapshot();
  return persistFleet({
    vehicles: current.vehicles.filter((item) => item.id !== id),
    deletedIds: uniqueIds([...current.deletedIds, id]),
    initialized: true,
    updatedAt: new Date().toISOString(),
    revision: (current.revision || 0) + 1,
  });
}

export function fleetStoreMode() {
  return hasRemoteFleetStore() ? "remote" : "local";
}
