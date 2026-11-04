"use client";

import { createContext, createElement, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { FALLBACK_VEHICLE_IMAGE } from "./images";
import type { Fuel, Transmission, Vehicle, VehicleStatus } from "./types";
import { uid } from "./utils";

export const VEHICLES_KEY = "olt-vehicles";
export const APP_STATE_KEY = "olt-app-state";
export const DELETED_VEHICLES_KEY = "olt-vehicles-deleted";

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
  };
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

function asFleet(list: Vehicle[] | undefined) {
  const deleted = new Set(readDeletedIds());
  return (list || [])
    .filter((item) => item?.id || item?.brand || item?.model)
    .map((item) => normalizeVehicle(item))
    .filter((item) => !deleted.has(item.id));
}

function readStoredFleet() {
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
    write(
      vehicles.map((vehicle) => ({
        ...vehicle,
        images: undefined,
        image: vehicle.image?.startsWith("data:") ? FALLBACK_VEHICLE_IMAGE : vehicle.image,
      })),
    );
  } catch {
    // Memory still holds the live fleet for this session.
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
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { vehicles, deletedIds: readDeletedIds() } }));
  try {
    getChannel()?.postMessage({ vehicles, deletedIds: readDeletedIds() });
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
      event.key !== DELETED_VEHICLES_KEY
    ) {
      return;
    }
    deletedMemory = null;
    memory = null;
    getFleet();
    notify();
  });
  window.addEventListener(EVENT_NAME, (event) => {
    const detail = (event as CustomEvent<{ vehicles?: Vehicle[]; deletedIds?: string[] }>).detail;
    if (Array.isArray(detail?.deletedIds)) mergeDeletedIds(detail.deletedIds);
    if (Array.isArray(detail?.vehicles)) applyIncoming(detail.vehicles, true);
  });
  window.addEventListener("focus", () => {
    void pullRemoteFleet();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void pullRemoteFleet();
  });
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
  const next = applyIncoming(vehicles, true);
  broadcast(next);
  syncFleetToApi(next);
  return next;
}

const FLEET_FETCH = { cache: "no-store" as RequestCache, next: { revalidate: 0 } };

function syncFleetToApi(vehicles: Vehicle[]) {
  if (typeof window === "undefined") return;
  void fetch("/api/vehicles", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vehicles, deletedIds: readDeletedIds() }),
    keepalive: true,
    ...FLEET_FETCH,
  }).catch(() => {
    // Local fleet already holds the update.
  });
}

type RemoteFleetPayload = {
  vehicles?: Vehicle[];
  deletedIds?: string[];
  initialized?: boolean;
};

function parseRemotePayload(payload: unknown): RemoteFleetPayload {
  if (Array.isArray(payload)) return { vehicles: payload as Vehicle[], deletedIds: [], initialized: true };
  if (payload && typeof payload === "object") return payload as RemoteFleetPayload;
  return { vehicles: [], deletedIds: [], initialized: false };
}

export function hydrateFleet(vehicles: Vehicle[]) {
  if (!Array.isArray(vehicles)) return getFleet();
  // Local catalog wins over SSR/seed HTML so deletes are not resurrected on refresh.
  const stored = readJson<Vehicle[]>(VEHICLES_KEY);
  if (Array.isArray(stored)) {
    applyIncoming(stored, false);
    remoteHydrated = true;
    notify();
    return getFleet();
  }
  const next = applyIncoming(vehicles, true);
  remoteHydrated = true;
  notify();
  return next;
}

export async function pullRemoteFleet() {
  if (typeof window === "undefined") return getFleet();
  if (syncingRemote) return getFleet();
  syncingRemote = true;
  try {
    const response = await fetch("/api/vehicles", FLEET_FETCH);
    if (response.ok) {
      const remote = parseRemotePayload(await response.json());
      if (Array.isArray(remote.deletedIds)) mergeDeletedIds(remote.deletedIds);

      const remoteVehicles = asFleet(remote.vehicles);
      const local = getFleet();

      // Cold/empty server should not wipe a newer local fleet (common on Vercel).
      if (remoteVehicles.length === 0 && local.length > 0) {
        applyIncoming(local, true);
      } else if (remote.initialized === false && local.length > 0 && remoteVehicles.length > 0) {
        // Uninitialized seed response: keep local deletions and prefer local catalog.
        applyIncoming(local.length ? local : remoteVehicles, true);
      } else {
        applyIncoming(remoteVehicles, true);
      }
      syncFleetToApi(getFleet());
    } else if (!memory) {
      applyIncoming(readStoredFleet(), false);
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
  // Re-adding a car with the same id clears its tombstone.
  persistDeletedIds(readDeletedIds().filter((id) => id !== normalized.id));
  const next = [normalized, ...getFleet().filter((item) => item.id !== normalized.id)];
  return setFleet(next);
}

export function removeFromFleet(id: string) {
  mergeDeletedIds([id]);
  const next = getFleet().filter((item) => item.id !== id);
  const saved = applyIncoming(next, true);
  broadcast(saved);

  if (typeof window !== "undefined") {
    void fetch(`/api/vehicles?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      keepalive: true,
      ...FLEET_FETCH,
    })
      .then(async (response) => {
        if (!response.ok) {
          syncFleetToApi(saved);
          return;
        }
        const remote = parseRemotePayload(await response.json());
        if (Array.isArray(remote.deletedIds)) mergeDeletedIds(remote.deletedIds);
        if (Array.isArray(remote.vehicles)) applyIncoming(remote.vehicles, true);
      })
      .catch(() => {
        syncFleetToApi(saved);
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
