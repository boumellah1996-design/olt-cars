import type { Rental, Reservation } from "./types";
import { overlaps } from "./utils";

export type BusyPeriod = { startAt: string; endAt: string };

// Reservations that still hold the car. "converted" means it became a rental.
const HOLDING_RESERVATION = ["pending", "confirmed", "converted"];
const HOLDING_RENTAL = ["active", "late"];

// Vehicle statuses that take the car off the market regardless of dates.
const OFF_MARKET = ["maintenance", "unavailable"];

export function isOffMarket(status: string | undefined) {
  return OFF_MARKET.includes((status || "available").toLowerCase());
}

export function busyPeriodsFor(vehicleId: string, reservations: Reservation[], rentals: Rental[]): BusyPeriod[] {
  const fromReservations = reservations
    .filter((item) => item.vehicleId === vehicleId && HOLDING_RESERVATION.includes(item.status))
    .map((item) => ({ startAt: item.startAt, endAt: item.endAt }));
  const fromRentals = rentals
    .filter((item) => item.vehicleId === vehicleId && HOLDING_RENTAL.includes(item.status))
    .map((item) => ({ startAt: item.startAt, endAt: item.endAt }));
  return [...fromReservations, ...fromRentals];
}

export function conflictsWith(startAt: string, endAt: string, periods: BusyPeriod[]) {
  if (!startAt || !endAt) return false;
  return periods.some((period) => overlaps(startAt, endAt, period.startAt, period.endAt));
}

// The booking holding the car right now, or else the next upcoming one.
export function nextBusyPeriod(periods: BusyPeriod[], now = new Date()) {
  const upcoming = periods
    .filter((period) => new Date(period.endAt) > now)
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  const first = upcoming[0];
  if (!first) return null;
  return { ...first, current: new Date(first.startAt) <= now };
}

function nextDay(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(y, m - 1, d + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// A whole calendar day counts as busy if any booking touches it.
export function dayIsBusy(ymd: string, periods: BusyPeriod[]) {
  if (!periods.length) return false;
  return conflictsWith(`${ymd}T00:00`, `${nextDay(ymd)}T00:00`, periods);
}
