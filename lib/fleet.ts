"use client";

import { createContext, createElement, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { FALLBACK_VEHICLE_IMAGE } from "./images";
import type { Fuel, Transmission, Vehicle, VehicleStatus } from "./types";
import { uid } from "./utils";

export const VEHICLES_KEY = "olt-vehicles";
export const APP_STATE_KEY = "olt-app-state";
export const DELETED_VEHICLES_KEY = "olt-vehicles-deleted";
export const FLEET_META_KEY = "olt-vehicles-meta";

const VEHICLE_STATUSES: VehicleStatus[] = ["available", "rented", "reserved", "maintenance", "unavailable"];
const FUELS: Fuel[] = ["essence", "diesel", "hybrid", "electric"];
const TRANSMISSIONS: Transmission[] = ["auto", "manual"];

const CHANNEL_NAME = "olt-fleet-sync";
const EVENT_NAME = "olt-fleet-changed";
const listeners = new Set<() => void>();
let memory: Vehicle[] | null = null;
let deletedMemory: string[] | null = null;
let channel: BroadcastChannel | null | undefined;
let syncingRemote = false;
let localRevision = 0;
let pendingPush = false;

function isVehicleStatus(value: unknown): value is VehicleStatus {
  return typeof value === "string" && VEHICLE_STATUSES.includes(value as VehicleStatus);
}

export function brandKey(value: string) {
  return value.trim().toLowerCase();
}

function prettyName(value: string) {
  return value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

export function normalizeVehicle(input: Partial<Vehicle> & Pick<Vehicle, "brand" | "model">): Vehicle {
  return {
    id: input.id || uid("veh"),
    brand: prettyName(input.brand || ""),
    model: (input.model || "").trim(),
    category: (input.category || "Confort").trim(),
    fuel: FUELS.includes(input.fuel as Fuel) ? (input.fuel as Fuel) : "essence",
    transmission: TRANSMISSIONS.includes(input.transmission as Transmission)
      ? (input.transmission as Transmission)
      : "auto",
    pricePerDay: Number(input.pricePerDay) || 0,
    price7Days: input.price7Days ? Number(input.price7Days) : undefined,
    image: input.image || input.images?.[0] || FALLBACK_VEHICLE_IMAGE,
    images: input.images?.length ? input.images : undefined,
    status: isVehicleStatus(input.status) ? input.status : "available",
    seats: Number(input.seats) || 5,
    year: Number(input.year) || new Date().getFullYear(),
    plate: (input.plate || "").trim(),
    color: (input.color || "Noir").trim(),
    insuranceExpiresAt: normalizeDateField(input.insuranceExpiresAt),
    oilChangeDueAt: normalizeDateField(input.oilChangeDueAt),
    gearboxOilDueAt: normalizeDateField(input.gearboxOilDueAt),
  };
}

function normalizeDateField(value: unknown) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined;
}

const EMPTY_FLEET: Vehicle[] = [];
let remoteHydrated = false;

function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function uniqueIds(ids: string[]) {
  return Array.from(new Set(ids.filter(Boolean)));
}

function readDeletedIds(): string[] {
  if (deletedMemory) return deletedMemory;
  const stored = readJson<string[]>(DELETED_VEHICLES_KEY);
  deletedMemory = Array.isArray(stored) ? uniqueIds(stored) : [];
  return deletedMemory;
}

function persistDeletedIds(ids: string[]) {
  deletedMemory = uniqueIds(ids);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DELETED_VEHICLES_KEY, JSON.stringify(deletedMemory));
  } catch {
    // Memory still holds the deleted ids for this session.
  }
}

function mergeDeletedIds(ids: string[]) {
  const next = uniqueIds([...readDeletedIds(), ...ids]);
  persistDeletedIds(next);
  return next;
}

function readMeta() {
  const meta = readJson<{ revision?: number }>(FLEET_META_KEY);
  localRevision = Number(meta?.revision) || localRevision || 0;
  return localRevision;
}

function writeMeta(revision: number) {
  localRevision = Math.max(0, Number(revision) || 0);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FLEET_META_KEY, JSON.stringify({ revision: localRevision }));
  } catch {
    // ignore quota issues for tiny meta
  }
}

function asFleet(list: Vehicle[] | undefined) {
  const deleted = new Set(readDeletedIds());
  return (list || [])
    .filter((item) => item?.id || item?.brand || item?.model)
    .map((item) => normalizeVehicle(item))
    .filter((item) => !deleted.has(item.id));
}

function usablePhoto(src: string | undefined) {
  return typeof src === "string" && src.length > 0 && src.length <= 120000 ? src : "";
}

function keepPhotos(vehicle: Vehicle, galleryLimit = 3): Vehicle {
  const gallery = (vehicle.images || []).map((src) => usablePhoto(src)).filter(Boolean).slice(0, galleryLimit);
  const image = usablePhoto(vehicle.image) || gallery[0] || FALLBACK_VEHICLE_IMAGE;
  return {
    ...vehicle,
    image,
    images: gallery.length ? gallery : undefined,
  };
}

function slimForSync(vehicles: Vehicle[]) {
  return vehicles.map((vehicle) => keepPhotos(vehicle));
}

function readStoredFleet() {
  readMeta();
  const dedicated = readJson<Vehicle[]>(VEHICLES_KEY);
  if (Array.isArray(dedicated)) return asFleet(dedicated);
  const nested = readJson<{ vehicles?: Vehicle[] }>(APP_STATE_KEY)?.vehicles;
  if (Array.isArray(nested)) return asFleet(nested);
  return [];
}

function notify() {
  listeners.forEach((listener) => listener());
}

function persistFleet(vehicles: Vehicle[]) {
  if (typeof window === "undefined") return;
  const write = (payload: Vehicle[]) => window.localStorage.setItem(VEHICLES_KEY, JSON.stringify(payload));
  try {
    write(vehicles);
    return;
  } catch {
    // Photos as data URLs can exceed quota; keep the cars without heavy images.
  }
  try {
    write(slimForSync(vehicles));
  } catch {
    try {
      write(vehicles.map((vehicle) => keepPhotos(vehicle, 1)));
    } catch {
      // Memory still holds the live fleet for this session.
    }
  }
}

function applyIncoming(vehicles: Vehicle[], persist = false) {
  memory = asFleet(vehicles);
  if (persist) persistFleet(memory);
  notify();
  return memory;
}

function getChannel() {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (channel === undefined) {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event) => {
        if (Array.isArray(event.data?.deletedIds)) mergeDeletedIds(event.data.deletedIds);
        if (typeof event.data?.revision === "number") writeMeta(event.data.revision);
        if (Array.isArray(event.data?.vehicles)) applyIncoming(event.data.vehicles, true);
      };
    } catch {
      channel = null;
    }
  }
  return channel;
}

function broadcast(vehicles: Vehicle[]) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(EVENT_NAME, {
      detail: { vehicles, deletedIds: readDeletedIds(), revision: localRevision },
    }),
  );
  try {
    getChannel()?.postMessage({ vehicles, deletedIds: readDeletedIds(), revision: localRevision });
  } catch {
    // ignore unsupported broadcast targets
  }
}

let syncBound = false;

function bindGlobalSync() {
  if (typeof window === "undefined" || syncBound) return;
  syncBound = true;
  getChannel();
  window.addEventListener("storage", (event) => {
    if (
      event.key !== VEHICLES_KEY &&
      event.key !== APP_STATE_KEY &&
      event.key !== DELETED_VEHICLES_KEY &&
      event.key !== FLEET_META_KEY
    ) {
      return;
    }
    deletedMemory = null;
    memory = null;
    getFleet();
    notify();
  });
  window.addEventListener(EVENT_NAME, (event) => {
    const detail = (event as CustomEvent<{ vehicles?: Vehicle[]; deletedIds?: string[]; revision?: number }>).detail;
    if (Array.isArray(detail?.deletedIds)) mergeDeletedIds(detail.deletedIds);
    if (typeof detail?.revision === "number") writeMeta(detail.revision);
    if (Array.isArray(detail?.vehicles)) applyIncoming(detail.vehicles, true);
  });
  window.addEventListener("focus", () => {
    void pullRemoteFleet();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void pullRemoteFleet();
  });
  window.setInterval(() => {
    void pullRemoteFleet();
  }, 4000);
}

bindGlobalSync();

export function getFleet(): Vehicle[] {
  if (memory) return memory;
  memory = typeof window === "undefined" ? EMPTY_FLEET : readStoredFleet();
  return memory;
}

export function getDeletedVehicleIds() {
  return readDeletedIds();
}

export function setFleet(vehicles: Vehicle[]) {
  writeMeta(Math.max(readMeta(), localRevision) + 1);
  pendingPush = true;
  const next = applyIncoming(vehicles, true);
  broadcast(next);
  void syncFleetToApi(next);
  return next;
}

function fleetUrl() {
  return `/api/vehicles?t=${Date.now()}`;
}

const FLEET_FETCH = { cache: "no-store" as RequestCache, next: { revalidate: 0 } };

async function syncFleetToApi(vehicles: Vehicle[]) {
  if (typeof window === "undefined") return false;
  try {
    const response = await fetch(fleetUrl(), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vehicles: slimForSync(vehicles),
        deletedIds: readDeletedIds(),
        revision: localRevision,
      }),
      ...FLEET_FETCH,
    });
    if (!response.ok) return false;
    const remote = parseRemotePayload(await response.json());
    if (typeof remote.revision === "number") writeMeta(remote.revision);
    pendingPush = false;
    return true;
  } catch {
    return false;
  }
}

type RemoteFleetPayload = {
  vehicles?: Vehicle[];
  deletedIds?: string[];
  initialized?: boolean;
  revision?: number;
  updatedAt?: string;
};

function parseRemotePayload(payload: unknown): RemoteFleetPayload {
  if (Array.isArray(payload)) return { vehicles: payload as Vehicle[], deletedIds: [], initialized: true };
  if (payload && typeof payload === "object") return payload as RemoteFleetPayload;
  return { vehicles: [], deletedIds: [], initialized: false };
}

export function hydrateFleet(vehicles: Vehicle[]) {
  if (!Array.isArray(vehicles)) return getFleet();
  // Prefer whatever is already in memory/local only until the first remote pull finishes.
  if (!remoteHydrated && memory?.length) {
    notify();
    return getFleet();
  }
  const next = applyIncoming(vehicles, !readJson<Vehicle[]>(VEHICLES_KEY));
  notify();
  return next;
}

export async function pullRemoteFleet() {
  if (typeof window === "undefined") return getFleet();
  if (syncingRemote) return getFleet();
  syncingRemote = true;
  try {
    const response = await fetch(fleetUrl(), FLEET_FETCH);
    if (!response.ok) {
      if (!memory) applyIncoming(readStoredFleet(), false);
      return getFleet();
    }

    const remote = parseRemotePayload(await response.json());
    if (Array.isArray(remote.deletedIds)) mergeDeletedIds(remote.deletedIds);

    const remoteRevision = Number(remote.revision) || 0;
    const remoteVehicles = asFleet(remote.vehicles);
    const local = getFleet();
    const localRev = readMeta();

    // Remote is authoritative when it is initialized and at least as fresh as local.
    if (remote.initialized && remoteRevision >= localRev) {
      writeMeta(remoteRevision);
      applyIncoming(remoteVehicles, true);
      pendingPush = false;
    } else if (remote.initialized && remoteRevision < localRev && local.length > 0) {
      // Local admin edits are newer — push them once.
      pendingPush = true;
      await syncFleetToApi(local);
    } else if (!remote.initialized && local.length > 0) {
      // Cold/seed server: push local fleet so Chrome/Edge share the same catalog.
      pendingPush = true;
      await syncFleetToApi(local);
    } else if (remoteVehicles.length > 0) {
      writeMeta(Math.max(remoteRevision, localRev));
      applyIncoming(remoteVehicles, true);
    } else if (!memory) {
      applyIncoming(readStoredFleet(), false);
    }

    if (pendingPush) {
      await syncFleetToApi(getFleet());
    }
  } catch {
    if (!memory) applyIncoming(readStoredFleet(), false);
  } finally {
    syncingRemote = false;
    remoteHydrated = true;
    notify();
  }
  return getFleet();
}

export function addToFleet(vehicle: Vehicle) {
  const normalized = normalizeVehicle(vehicle);
  persistDeletedIds(readDeletedIds().filter((id) => id !== normalized.id));
  const next = [normalized, ...getFleet().filter((item) => item.id !== normalized.id)];
  return setFleet(next);
}

export function removeFromFleet(id: string) {
  mergeDeletedIds([id]);
  writeMeta(Math.max(readMeta(), localRevision) + 1);
  pendingPush = true;
  const next = getFleet().filter((item) => item.id !== id);
  const saved = applyIncoming(next, true);
  broadcast(saved);

  if (typeof window !== "undefined") {
    void fetch(`${fleetUrl()}&id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      keepalive: true,
      ...FLEET_FETCH,
    })
      .then(async (response) => {
        if (!response.ok) {
          await syncFleetToApi(saved);
          return;
        }
        const remote = parseRemotePayload(await response.json());
        if (Array.isArray(remote.deletedIds)) mergeDeletedIds(remote.deletedIds);
        if (typeof remote.revision === "number") writeMeta(remote.revision);
        if (Array.isArray(remote.vehicles)) applyIncoming(remote.vehicles, true);
        pendingPush = false;
      })
      .catch(() => {
        void syncFleetToApi(saved);
      });
  }

  return saved;
}

export function updateFleet(updater: (current: Vehicle[]) => Vehicle[]) {
  return setFleet(updater(getFleet()));
}

export function subscribeFleet(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

type FleetContextValue = {
  vehicles: Vehicle[];
  ready: boolean;
};

const FleetContext = createContext<FleetContextValue | null>(null);

function useFleetSnapshot(): FleetContextValue {
  const vehicles = useSyncExternalStore(subscribeFleet, getFleet, () => EMPTY_FLEET);
  const ready = useSyncExternalStore(
    subscribeFleet,
    () => remoteHydrated,
    () => false,
  );
  return useMemo(() => ({ vehicles, ready }), [vehicles, ready]);
}

export function FleetProvider({ children }: { children: React.ReactNode }) {
  const value = useFleetSnapshot();
  useEffect(() => {
    void pullRemoteFleet();
  }, []);
  return createElement(FleetContext.Provider, { value }, children);
}

export function useFleet() {
  const ctx = useContext(FleetContext);
  const snapshot = useFleetSnapshot();
  return ctx || snapshot;
}
