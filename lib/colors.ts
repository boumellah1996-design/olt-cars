import type { Locale } from "./types";

type ColorLabels = Record<Locale, string>;

const COLORS: Record<string, ColorLabels> = {
  white: { fr: "Blanc", en: "White", es: "Blanco", ar: "أبيض" },
  black: { fr: "Noir", en: "Black", es: "Negro", ar: "أسود" },
  grey: { fr: "Gris", en: "Grey", es: "Gris", ar: "رمادي" },
  silver: { fr: "Argent", en: "Silver", es: "Plata", ar: "فضي" },
  red: { fr: "Rouge", en: "Red", es: "Rojo", ar: "أحمر" },
  blue: { fr: "Bleu", en: "Blue", es: "Azul", ar: "أزرق" },
  green: { fr: "Vert", en: "Green", es: "Verde", ar: "أخضر" },
  yellow: { fr: "Jaune", en: "Yellow", es: "Amarillo", ar: "أصفر" },
  orange: { fr: "Orange", en: "Orange", es: "Naranja", ar: "برتقالي" },
  brown: { fr: "Marron", en: "Brown", es: "Marrón", ar: "بني" },
  beige: { fr: "Beige", en: "Beige", es: "Beige", ar: "بيج" },
};

const ALIASES: Record<string, string> = {
  blanc: "white", blanche: "white", white: "white", blanco: "white", "أبيض": "white",
  noir: "black", noire: "black", black: "black", negro: "black", "أسود": "black",
  gris: "grey", grise: "grey", grey: "grey", gray: "grey", "رمادي": "grey",
  argent: "silver", argente: "silver", silver: "silver", plata: "silver", plateado: "silver", "فضي": "silver",
  rouge: "red", red: "red", rojo: "red", "أحمر": "red",
  bleu: "blue", bleue: "blue", blue: "blue", azul: "blue", "أزرق": "blue",
  vert: "green", verte: "green", green: "green", verde: "green", "أخضر": "green",
  jaune: "yellow", yellow: "yellow", amarillo: "yellow", "أصفر": "yellow",
  orange: "orange", naranja: "orange", "برتقالي": "orange",
  marron: "brown", brun: "brown", brown: "brown", "بني": "brown",
  beige: "beige", "بيج": "beige",
};

function normalize(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const LOOKUP = new Map(Object.entries(ALIASES).map(([alias, key]) => [normalize(alias), key]));

export function colorLabel(color: string, locale: Locale) {
  const key = LOOKUP.get(normalize(color));
  return key ? COLORS[key][locale] : color;
}
