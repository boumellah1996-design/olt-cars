"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Building2, MapPin, Plane, Search, Truck } from "lucide-react";
import { DateRangePicker } from "@/components/frontend/DateRangePicker";
import { AGENCIES, AIRPORTS } from "lib/data";
import { useI18n } from "lib/i18n";
import type { Locale, PickupType } from "lib/types";
import { cn } from "lib/utils";

function placeLabel(
  item: { labelAr: string; labelFr: string; labelEn: string; labelEs: string },
  locale: Locale,
) {
  if (locale === "ar") return item.labelAr;
  if (locale === "en") return item.labelEn;
  if (locale === "es") return item.labelEs;
  return item.labelFr;
}

const deliveryOptions: Record<Locale, string[]> = {
  ar: ["التوصيل إلى المنزل — الجزائر العاصمة", "التوصيل إلى الفندق"],
  fr: ["Livraison à domicile — Alger", "Livraison hôtel"],
  en: ["Home delivery — Algiers", "Hotel delivery"],
  es: ["Entrega a domicilio — Argel", "Entrega en hotel"],
};

export function HeroSearch({ compact = false }: { compact?: boolean }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [pickupType, setPickupType] = useState<PickupType>("agency");
  const [location, setLocation] = useState(() => placeLabel(AGENCIES[0], locale));
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");

  const options = useMemo(() => {
    if (pickupType === "airport") return AIRPORTS.map((item) => placeLabel(item, locale));
    if (pickupType === "delivery") return deliveryOptions[locale];
    return AGENCIES.map((item) => placeLabel(item, locale));
  }, [pickupType, locale]);

  useEffect(() => {
    if (pickupType === "agency") setLocation(placeLabel(AGENCIES[0], locale));
    else if (pickupType === "airport") setLocation(placeLabel(AIRPORTS[0], locale));
    else setLocation(deliveryOptions[locale][0]);
  }, [locale, pickupType]);

  function onTab(next: PickupType) {
    setPickupType(next);
    if (next === "agency") setLocation(placeLabel(AGENCIES[0], locale));
    if (next === "airport") setLocation(placeLabel(AIRPORTS[0], locale));
    if (next === "delivery") setLocation(deliveryOptions[locale][0]);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams({
      type: pickupType,
      location,
      start: startAt,
      end: endAt,
    });
    router.push(`/vehicles?${params.toString()}`);
  }

  const tabs: { id: PickupType; label: string; icon: typeof Plane }[] = [
    { id: "airport", label: t.hero.airport, icon: Plane },
    { id: "agency", label: t.hero.agency, icon: Building2 },
    { id: "delivery", label: t.hero.delivery, icon: Truck },
  ];

  return (
    <form
      onSubmit={onSubmit}
      className={cn(
        "relative overflow-visible rounded-[28px] border border-neutral-200/80 bg-white p-4 shadow-2xl shadow-black/25 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6",
        compact ? "mx-auto max-w-6xl" : "mx-auto max-w-5xl",
      )}
    >
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-full bg-neutral-100 p-1 dark:bg-zinc-800">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = pickupType === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTab(tab.id)}
              aria-pressed={active}
              className={cn(
                "flex h-10 items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold transition",
                active
                  ? "bg-neutral-950 text-white shadow-sm dark:bg-white dark:text-zinc-950"
                  : "text-neutral-600 hover:bg-white/70 hover:text-neutral-950 dark:text-zinc-400 dark:hover:bg-zinc-700/60 dark:hover:text-white",
              )}
            >
              <Icon size={16} />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <p className="mb-4 text-sm text-neutral-600 dark:text-zinc-400">
        {pickupType === "airport" ? t.hero.airportNote : pickupType === "delivery" ? t.hero.deliveryNote : t.hero.hint}
      </p>

      <div className="grid gap-3 lg:grid-cols-[1.2fr_minmax(0,2fr)_auto]">
        <label className="block">
          <span className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-600 dark:text-zinc-400">
            <MapPin size={12} /> {t.hero.pickupReturn}
          </span>
          <select
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="h-12 w-full cursor-pointer rounded-full border border-neutral-300 bg-neutral-50 px-4 text-sm font-medium text-neutral-900 transition hover:border-neutral-400 hover:bg-white focus:border-neutral-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-neutral-950/10 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:hover:border-zinc-500 dark:focus:border-white dark:focus:ring-white/10"
          >
            {options.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </label>
        <DateRangePicker
          startAt={startAt}
          endAt={endAt}
          onChange={(start, end) => {
            setStartAt(start);
            setEndAt(end);
          }}
        />
        <button
          type="submit"
          className="btn-cta mt-6 flex h-12 items-center justify-center gap-2 px-7 text-sm font-bold"
        >
          <Search size={16} />
          {t.hero.search}
        </button>
      </div>
    </form>
  );
}
