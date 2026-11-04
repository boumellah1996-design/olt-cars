import fs from "fs";
import path from "path";
import { initialState } from "./data";
import type { Vehicle } from "./types";

export type FleetFile = {
  vehicles: Vehicle[];
  deletedIds: string[];
  initialized: boolean;
};

const FILE = path.join(process.cwd(), "data", "vehicles.json");
let memory: FleetFile | null = null;

function uniqueIds(ids: string[]) {
  return Array.from(new Set(ids.filter(Boolean)));
}

function seedVehicles() {
  return initialState.vehicles.map((item) => ({ ...item }));
}

function emptyFleet(): FleetFile {
  return { vehicles: [], deletedIds: [], initialized: false };
}

function normalizeFleet(input: Partial<FleetFile> | null | undefined): FleetFile {
  const deletedIds = uniqueIds(Array.isArray(input?.deletedIds) ? input!.deletedIds! : []);
  const deleted = new Set(deletedIds);
  const hasVehicles = Array.isArray(input?.vehicles);
  const initialized = Boolean(input?.initialized) || hasVehicles || deletedIds.length > 0;

  if (!initialized) {
    return {
      vehicles: seedVehicles().filter((item) => !deleted.has(item.id)),
      deletedIds,
      initialized: false,
    };
  }

  return {
    vehicles: (hasVehicles ? input!.vehicles! : [])
      .filter((item) => item && typeof item.id === "string" && !deleted.has(item.id))
      .map((item) => ({ ...item })),
    deletedIds,
    initialized: true,
  };
}

function readFile(): FleetFile {
  if (memory) return memory;
  try {
    const raw = fs.readFileSync(FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<FleetFile> | Vehicle[];
    if (Array.isArray(parsed)) {
      memory = normalizeFleet({ vehicles: parsed, deletedIds: [], initialized: true });
      return memory;
    }
    memory = normalizeFleet(parsed as Partial<FleetFile>);
    return memory;
  } catch {
    // First run or unreadable file.
  }
  memory = emptyFleet();
  return memory;
}

function writeFile(data: FleetFile) {
  memory = normalizeFleet(data);
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(memory, null, 2), "utf8");
  } catch {
    // Serverless/read-only hosts keep the in-memory copy for this instance.
  }
  return memory;
}

export function getFleetSnapshot(): FleetFile {
  const current = readFile();
  if (!current.initialized) {
    return {
      vehicles: seedVehicles().filter((item) => !new Set(current.deletedIds).has(item.id)),
      deletedIds: current.deletedIds,
      initialized: false,
    };
  }
  return current;
}

export function listVehicles() {
  return getFleetSnapshot().vehicles;
}

export function listDeletedIds() {
  return getFleetSnapshot().deletedIds;
}

export function replaceVehicles(vehicles: Vehicle[], deletedIds?: string[]) {
  const current = readFile();
  const nextDeleted = uniqueIds(deletedIds ?? current.deletedIds);
  return writeFile({
    vehicles,
    deletedIds: nextDeleted,
    initialized: true,
  });
}

export function deleteVehicle(id: string) {
  const current = getFleetSnapshot();
  return writeFile({
    vehicles: current.vehicles.filter((item) => item.id !== id),
    deletedIds: uniqueIds([...current.deletedIds, id]),
    initialized: true,
  });
}
