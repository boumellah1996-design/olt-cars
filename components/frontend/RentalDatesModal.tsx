"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { DateRangePicker } from "@/components/frontend/DateRangePicker";
import { useI18n } from "lib/i18n";
import type { PickupType } from "lib/types";
import { conflictsWith, type BusyPeriod } from "lib/availability";
import { hasMinimumRental, MIN_RENTAL_DAYS } from "lib/utils";

export function RentalDatesModal({
  vehicleId,
  pickupType,
  location,
  busy = [],
  notice,
  onClose,
}: {
  vehicleId: string;
  pickupType: PickupType;
  location: string;
  busy?: BusyPeriod[];
  notice?: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const complete = Boolean(startAt && endAt);
  const clashes = complete && conflictsWith(startAt, endAt, busy);
  const valid = complete && hasMinimumRental(startAt, endAt) && !clashes;
  const days = String(MIN_RENTAL_DAYS);

  function onContinue() {
    if (!valid) return;
    const params = new URLSearchParams({
      vehicle: vehicleId,
      start: startAt,
      end: endAt,
      type: pickupType,
      location,
    });
    router.push(`/booking?${params.toString()}`);
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.catalog.rentalDatesTitle}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-card dark:bg-zinc-900"
      >
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xl font-black">{t.catalog.rentalDatesTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.actions.close}
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X size={18} />
          </button>
        </div>
        <p className="text-sm text-zinc-500">{t.catalog.minDaysNote.replace("{days}", days)}</p>
        {notice ? (
          <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
            {notice}
          </p>
        ) : null}
        {!complete ? <p className="mt-3 text-sm font-semibold text-zinc-900 dark:text-white">{t.catalog.selectDateFirst}</p> : null}

        <DateRangePicker
          inline
          startAt={startAt}
          endAt={endAt}
          busy={busy}
          onChange={(start, end) => {
            setStartAt(start);
            setEndAt(end);
          }}
        />

        {clashes ? (
          <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
            {t.catalog.busyDates}
          </p>
        ) : complete && !hasMinimumRental(startAt, endAt) ? (
          <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
            {t.catalog.minDaysError.replace("{days}", days)}
          </p>
        ) : null}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm">
            {t.actions.close}
          </button>
          <button
            type="button"
            onClick={onContinue}
            disabled={!valid}
            className="btn-cta px-5 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t.catalog.continueBooking}
          </button>
        </div>
      </div>
    </div>
  );
}
