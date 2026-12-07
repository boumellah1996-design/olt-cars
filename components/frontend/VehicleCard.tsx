"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Fuel, Gauge } from "lucide-react";
import { RentalDatesModal } from "@/components/frontend/RentalDatesModal";
import { busyPeriodsFor, conflictsWith, isOffMarket, nextBusyPeriod } from "lib/availability";
import { colorLabel } from "lib/colors";
import { useI18n } from "lib/i18n";
import { useStore } from "lib/store";
import type { PickupType, Vehicle } from "lib/types";
import { FALLBACK_VEHICLE_IMAGE } from "lib/images";
import { cn, formatDA, formatDate } from "lib/utils";

export function VehicleCard({
  vehicle,
  startAt,
  endAt,
  pickupType,
  location,
}: {
  vehicle: Vehicle;
  startAt?: string;
  endAt?: string;
  pickupType?: string;
  location?: string;
}) {
  const { t, locale } = useI18n();
  const [picking, setPicking] = useState(false);
  const { state } = useStore();
  const busyPeriods = useMemo(
    () => busyPeriodsFor(vehicle.id, state.reservations, state.rentals),
    [vehicle.id, state.reservations, state.rentals],
  );
  const hasSearchDates = Boolean(startAt && endAt);
  const clashes = hasSearchDates && conflictsWith(startAt!, endAt!, busyPeriods);
  const query = new URLSearchParams({
    start: startAt || "",
    end: endAt || "",
    type: pickupType || "agency",
    location: location || "",
  }).toString();

  // Reserved or rented cars stay bookable on the dates they are free; only maintenance/unavailable closes the car.
  const bookable = !isOffMarket(vehicle.status);
  const needsDates = bookable && !hasSearchDates;
  const pickOtherDates = bookable && clashes;
  const image = vehicle.image || vehicle.images?.[0] || FALLBACK_VEHICLE_IMAGE;
  const nextBusy = nextBusyPeriod(busyPeriods);
  const reservedLabel = nextBusy
    ? (nextBusy.current ? t.catalog.reservedNow : t.catalog.reservedSoon)
        .replace("{from}", formatDate(nextBusy.startAt, locale))
        .replace("{to}", formatDate(nextBusy.endAt, locale))
    : "";

  const bookHref = `/booking?vehicle=${vehicle.id}&${query}`;
  const badge =
    "inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/10 px-3 py-1 text-xs font-medium text-neutral-200";
  const action =
    "group/action mt-6 inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-yellow transition hover:text-yellow-300";
  const arrow = <ArrowRight size={15} className="transition-transform group-hover/action:translate-x-0.5 rtl:rotate-180" />;

  return (
    <article className="vehicle-card group overflow-hidden rounded-[28px] bg-[#0F1115] text-white shadow-soft">
      <div className="grid md:grid-cols-[0.9fr_1.1fr]">
        <div className="flex flex-col justify-between p-5 sm:p-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-400">
              {vehicle.brand} {vehicle.model}
            </p>
            <p className="mt-2 text-sm text-neutral-400">{vehicle.category}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className={badge}>
                <Gauge size={12} />
                {t.transmission[vehicle.transmission] ?? vehicle.transmission}
              </span>
              <span className={badge}>
                <Fuel size={12} />
                {t.fuel[vehicle.fuel] ?? vehicle.fuel}
              </span>
            </div>
            <p className="mt-3 text-xs text-neutral-300">
              {t.catalog.year} {vehicle.year} · {vehicle.seats} {t.catalog.seats}
              {vehicle.color ? ` · ${colorLabel(vehicle.color, locale)}` : ""}
            </p>
            {clashes ? <p className="mt-3 text-xs text-rose-300">{t.catalog.busyDates}</p> : null}
          </div>
          {needsDates || pickOtherDates ? (
            <button type="button" onClick={() => setPicking(true)} className={action}>
              {pickOtherDates ? t.catalog.chooseOtherDates : t.catalog.chooseDates}
              {arrow}
            </button>
          ) : bookable ? (
            <Link href={bookHref} className={action}>
              {t.catalog.bookNow}
              {arrow}
            </Link>
          ) : (
            <p className="mt-6 text-sm font-medium text-neutral-500">{t.catalog.unavailable}</p>
          )}
        </div>
        <div className="relative min-h-[220px] overflow-hidden bg-neutral-800">
          <img
            src={image}
            alt={`${vehicle.brand} ${vehicle.model}`}
            className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
          />
          {nextBusy ? (
            <span
              className={cn(
                "absolute end-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white shadow-lg backdrop-blur",
                nextBusy.current ? "bg-rose-600/90 shadow-rose-900/40" : "bg-orange-500/90 shadow-orange-900/40",
              )}
            >
              <AlertTriangle size={13} />
              {reservedLabel}
            </span>
          ) : null}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#0F1115] to-transparent md:hidden" />
          <div className="pointer-events-none absolute inset-y-0 start-0 hidden w-20 bg-gradient-to-r from-[#0F1115] to-transparent rtl:bg-gradient-to-l md:block" />
          {vehicle.images && vehicle.images.length > 1 ? (
            <div className="absolute inset-x-2 bottom-2 flex gap-1">
              {vehicle.images.slice(0, 4).map((src, index) => (
                <img
                  key={`${vehicle.id}-thumb-${index}`}
                  src={src}
                  alt=""
                  className="h-10 w-10 rounded-lg object-cover ring-1 ring-white/40"
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-white/10 px-5 py-4">
        <div>
          <p className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-brand-yellow">{formatDA(vehicle.pricePerDay, locale)}</span>
            <span className="text-xs text-neutral-400">{t.catalog.perDay}</span>
          </p>
          {vehicle.price7Days ? (
            <p className="mt-1 text-sm font-medium text-neutral-300">
              {formatDA(vehicle.price7Days, locale)} · {t.table.price7Days}
            </p>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Link
            href={`/vehicles/${vehicle.id}?${query}`}
            className="rounded-full border border-white/10 bg-white/10 px-4 py-2 text-sm font-medium transition hover:bg-white/15"
          >
            {t.catalog.details}
          </Link>
          {needsDates || pickOtherDates ? (
            <button type="button" onClick={() => setPicking(true)} className="btn-cta px-4 py-2 text-sm">
              {pickOtherDates ? t.catalog.chooseOtherDates : t.catalog.book}
            </button>
          ) : (
            <Link
              href={bookable ? bookHref : `/vehicles/${vehicle.id}`}
              className="btn-cta px-4 py-2 text-sm"
            >
              {bookable ? t.catalog.book : t.catalog.unavailable}
            </Link>
          )}
        </div>
        {picking ? (
          <RentalDatesModal
            vehicleId={vehicle.id}
            pickupType={(pickupType || "agency") as PickupType}
            location={location || ""}
            busy={busyPeriods}
            notice={clashes ? t.catalog.busyDates : undefined}
            onClose={() => setPicking(false)}
          />
        ) : null}
      </div>
    </article>
  );
}
