"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useMemo, useState } from "react";
import { Building2, MapPin, Plane, Truck } from "lucide-react";
import { PageBackRow } from "@/components/frontend/BackButton";
import { PublicLayout } from "@/components/frontend/PublicLayout";
import { RentalDatesModal } from "@/components/frontend/RentalDatesModal";
import { busyPeriodsFor, conflictsWith } from "lib/availability";
import { useFleet } from "lib/fleet";
import { useI18n } from "lib/i18n";
import { getOps, pullRemoteReservations } from "lib/ops";
import { isPickupType, placeOptions } from "lib/places";
import { useStore } from "lib/store";
import type { PickupType } from "lib/types";
import { cn, daysBetween, formatDA, hasMinimumRental } from "lib/utils";

function BookingContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { t, locale } = useI18n();
  const { createReservation, state } = useStore();
  const { vehicles } = useFleet();
  const vehicle = vehicles.find((item) => item.id === params.get("vehicle"));
  const startAt = params.get("start") || "";
  const endAt = params.get("end") || "";
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappDifferent, setWhatsappDifferent] = useState(false);
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [pickingDates, setPickingDates] = useState(false);
  const [conflictNow, setConflictNow] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const initialType = params.get("type");
  const [pickupType, setPickupType] = useState<PickupType>(isPickupType(initialType) ? initialType : "agency");
  const [place, setPlace] = useState(params.get("location") || "");
  const [address, setAddress] = useState("");
  const options = useMemo(() => {
    const list = placeOptions(pickupType, locale);
    return place && !list.includes(place) ? [place, ...list] : list;
  }, [pickupType, locale, place]);
  const selectedPlace = place || options[0];

  function onPickupType(next: PickupType) {
    setPickupType(next);
    setPlace(placeOptions(next, locale)[0]);
  }

  if (!vehicle) {
    return (
      <PublicLayout hideBack>
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <PageBackRow />
          {t.catalog.empty}
        </div>
      </PublicLayout>
    );
  }

  const busyPeriods = busyPeriodsFor(vehicle.id, state.reservations, state.rentals);
  const hasDates = hasMinimumRental(startAt, endAt);
  // Once this visitor has booked, show the success screen instead of their own new booking as a clash.
  const clash = !done && hasDates && (conflictNow || conflictsWith(startAt, endAt, busyPeriods));
  const days = hasDates ? daysBetween(startAt, endAt) : 0;
  const total = vehicle.pricePerDay * days;
  const pickupTabs: { id: PickupType; label: string; icon: typeof Plane }[] = [
    { id: "agency", label: t.hero.agency, icon: Building2 },
    { id: "airport", label: t.hero.airport, icon: Plane },
    { id: "delivery", label: t.hero.delivery, icon: Truck },
  ];

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (clash || submitting) return;
    setSubmitting(true);
    setSubmitFailed(false);
    // Refresh the shared bookings first so the server check runs against the latest list.
    await pullRemoteReservations();
    const reservation = await createReservation({
      clientName: name,
      clientPhone: phone,
      clientWhatsapp: whatsappDifferent && whatsapp.trim() ? whatsapp.trim() : undefined,
      clientEmail: email,
      vehicleId: vehicle!.id,
      pickupType,
      location: pickupType === "delivery" && address.trim() ? `${selectedPlace} · ${address.trim()}` : selectedPlace,
      startAt: startAt || new Date().toISOString(),
      endAt: endAt || new Date(Date.now() + 86400000).toISOString(),
    });
    setSubmitting(false);
    if (!reservation) {
      // Re-pull: if someone else took the slot, show conflict; otherwise show a save error.
      await pullRemoteReservations();
      const latest = getOps();
      const stillFree = !conflictsWith(
        startAt || "",
        endAt || "",
        busyPeriodsFor(vehicle!.id, latest.reservations, latest.rentals),
      );
      if (stillFree) setSubmitFailed(true);
      else setConflictNow(true);
      return;
    }
    setDone(reservation.code);
  }

  return (
    <PublicLayout hideBack>
      <div className="mx-auto max-w-2xl px-4 py-14">
        <div className="rounded-[28px] bg-white p-8 shadow-card dark:bg-zinc-900">
          <PageBackRow />
          <h1 className="text-3xl font-black">{t.booking.title}</h1>
          <p className="mt-2 text-zinc-500">
            {vehicle.brand} {vehicle.model}
            {hasDates ? ` · ${formatDA(total, locale)}` : ""}
          </p>

          {!hasDates || clash ? (
            <div className="mt-8 rounded-2xl bg-zinc-50 p-6 dark:bg-zinc-800">
              <p className={clash ? "font-semibold text-rose-600 dark:text-rose-400" : "font-semibold"}>
                {clash ? t.catalog.busyDates : t.catalog.selectDateFirst}
              </p>
              <button
                type="button"
                onClick={() => setPickingDates(true)}
                className="btn-cta mt-4 px-5 py-2 text-sm"
              >
                {clash ? t.catalog.chooseOtherDates : t.catalog.chooseDates}
              </button>
              {pickingDates ? (
                <RentalDatesModal
                  vehicleId={vehicle.id}
                  pickupType={pickupType}
                  location={selectedPlace}
                  busy={busyPeriods}
                  onClose={() => setPickingDates(false)}
                />
              ) : null}
            </div>
          ) : done ? (
            <div className="mt-8 rounded-2xl bg-zinc-50 p-6 dark:bg-zinc-800">
              <p className="text-lg font-semibold">{t.booking.success}</p>
              <p className="mt-2 text-sm text-zinc-500">{t.booking.code}</p>
              <p className="mt-1 text-2xl font-black">{done}</p>
              <button
                type="button"
                onClick={() => router.push(`/follow?code=${done}`)}
                className="btn-cta mt-6 px-5 py-2 text-sm"
              >
                {t.nav.follow}
              </button>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="mt-8 grid gap-4">
              <fieldset className="grid gap-3 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-700">
                <legend className="px-1 text-sm font-semibold">{t.booking.pickupTitle}</legend>
                <div className="grid grid-cols-3 gap-1 rounded-full bg-zinc-100 p-1 dark:bg-zinc-800">
                  {pickupTabs.map((tab) => {
                    const Icon = tab.icon;
                    const active = pickupType === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => onPickupType(tab.id)}
                        aria-pressed={active}
                        className={cn(
                          "flex h-10 items-center justify-center gap-2 rounded-full px-2 text-sm font-semibold transition",
                          active
                            ? "bg-zinc-950 text-white shadow-sm dark:bg-white dark:text-zinc-950"
                            : "text-zinc-600 hover:bg-white/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-700/60 dark:hover:text-white",
                        )}
                      >
                        <Icon size={16} />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                {pickupType !== "agency" ? (
                  <p className="text-xs text-zinc-500">
                    {pickupType === "airport" ? t.hero.airportNote : t.hero.deliveryNote}
                  </p>
                ) : null}
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    <MapPin size={12} /> {t.booking.place}
                  </span>
                  <select
                    value={selectedPlace}
                    onChange={(e) => setPlace(e.target.value)}
                    className="h-12 w-full rounded-full border border-zinc-200 bg-white px-4 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  >
                    {options.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </label>
                {pickupType === "delivery" ? (
                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                      {t.booking.address}
                    </span>
                    <input
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={t.booking.addressPlaceholder}
                      className="h-12 w-full rounded-full border border-zinc-200 px-4 dark:border-zinc-700 dark:bg-zinc-950"
                    />
                  </label>
                ) : null}
              </fieldset>
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder={t.booking.name} className="h-12 rounded-full border border-zinc-200 px-4 dark:border-zinc-700 dark:bg-zinc-950" />
              <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t.booking.phone} className="h-12 rounded-full border border-zinc-200 px-4 dark:border-zinc-700 dark:bg-zinc-950" />
              <label className="flex cursor-pointer items-center gap-2 px-2 text-sm text-zinc-600 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={whatsappDifferent}
                  onChange={(e) => setWhatsappDifferent(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                {t.booking.whatsappDifferent}
              </label>
              {whatsappDifferent ? (
                <input
                  required
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder={t.booking.whatsapp}
                  className="h-12 rounded-full border border-zinc-200 px-4 dark:border-zinc-700 dark:bg-zinc-950"
                />
              ) : null}
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.booking.email} className="h-12 rounded-full border border-zinc-200 px-4 dark:border-zinc-700 dark:bg-zinc-950" />
              {submitFailed ? <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{t.booking.submitError}</p> : null}
              <button type="submit" disabled={submitting} className="h-12 rounded-full bg-zinc-950 text-sm font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-zinc-950">
                {submitting ? t.booking.sending : t.booking.confirm}
              </button>
            </form>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}

export default function BookingPage() {
  return (
    <Suspense>
      <BookingContent />
    </Suspense>
  );
}
