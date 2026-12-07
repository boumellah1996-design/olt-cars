import { AGENCIES, AIRPORTS } from "./data";
import type { Locale, PickupType } from "./types";

export function placeLabel(
  item: { labelAr: string; labelFr: string; labelEn: string; labelEs: string },
  locale: Locale,
) {
  if (locale === "ar") return item.labelAr;
  if (locale === "en") return item.labelEn;
  if (locale === "es") return item.labelEs;
  return item.labelFr;
}

export const deliveryOptions: Record<Locale, string[]> = {
  ar: ["التوصيل إلى المنزل — الجزائر العاصمة", "التوصيل إلى الفندق"],
  fr: ["Livraison à domicile — Alger", "Livraison hôtel"],
  en: ["Home delivery — Algiers", "Hotel delivery"],
  es: ["Entrega a domicilio — Argel", "Entrega en hotel"],
};

export function placeOptions(pickupType: PickupType, locale: Locale) {
  if (pickupType === "airport") return AIRPORTS.map((item) => placeLabel(item, locale));
  if (pickupType === "delivery") return deliveryOptions[locale];
  return AGENCIES.map((item) => placeLabel(item, locale));
}

export function isPickupType(value: string | null): value is PickupType {
  return value === "agency" || value === "airport" || value === "delivery";
}
