"use client";

import { ChangeEvent } from "react";
import { ImagePlus, X } from "lucide-react";
import { compressImageFile } from "lib/images";
import { useI18n } from "lib/i18n";
import type { Fuel, Transmission, Vehicle, VehicleStatus } from "lib/types";

const fieldClass =
  "h-11 w-full rounded-full border border-zinc-200 px-4 text-sm dark:border-zinc-700 dark:bg-zinc-950";

const FUELS: Fuel[] = ["essence", "diesel", "hybrid", "electric"];
const TRANSMISSIONS: Transmission[] = ["auto", "manual"];
const STATUSES: VehicleStatus[] = ["available", "rented", "reserved", "maintenance", "unavailable"];

export type VehicleFormValues = Pick<
  Vehicle,
  | "brand"
  | "model"
  | "category"
  | "fuel"
  | "transmission"
  | "pricePerDay"
  | "price7Days"
  | "image"
  | "images"
  | "seats"
  | "year"
  | "plate"
  | "color"
  | "status"
  | "insuranceExpiresAt"
  | "oilChangeDueAt"
  | "gearboxOilDueAt"
>;

function readDateField(data: FormData, key: string) {
  const value = String(data.get(key) || "").trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

export function readVehicleForm(data: FormData, photos: string[], fallbackImage: string): VehicleFormValues {
  const fuel = String(data.get("fuel") || "essence") as Fuel;
  const transmission = String(data.get("transmission") || "auto") as Transmission;
  const status = String(data.get("status") || "available") as VehicleStatus;
  return {
    brand: String(data.get("brand") || ""),
    model: String(data.get("model") || ""),
    category: String(data.get("category") || "").trim() || "Confort",
    fuel: FUELS.includes(fuel) ? fuel : "essence",
    transmission: TRANSMISSIONS.includes(transmission) ? transmission : "auto",
    pricePerDay: Number(data.get("price") || 0),
    price7Days: Number(data.get("price7Days") || 0) || undefined,
    image: photos[0] || fallbackImage,
    images: photos.length ? photos : undefined,
    seats: Number(data.get("seats") || 0) || 5,
    year: Number(data.get("year") || 0) || new Date().getFullYear(),
    plate: String(data.get("plate") || ""),
    color: String(data.get("color") || "").trim() || "Noir",
    status: STATUSES.includes(status) ? status : "available",
    insuranceExpiresAt: readDateField(data, "insuranceExpiresAt"),
    oilChangeDueAt: readDateField(data, "oilChangeDueAt"),
    gearboxOilDueAt: readDateField(data, "gearboxOilDueAt"),
  };
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 px-1 text-sm font-medium text-zinc-800 dark:text-zinc-100">{label}</p>
      {children}
    </div>
  );
}

function PriceInput({
  name,
  label,
  required,
  defaultValue,
}: {
  name: string;
  label: string;
  required?: boolean;
  defaultValue?: number;
}) {
  const { t } = useI18n();
  return (
    <Labeled label={label}>
      <div className="relative" dir="ltr">
        <input
          name={name}
          type="number"
          min="0"
          step="1"
          required={required}
          defaultValue={defaultValue || ""}
          placeholder={label}
          className={`${fieldClass} pe-16`}
        />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-zinc-700 dark:text-zinc-200">
          {t.table.currency}
        </span>
      </div>
    </Labeled>
  );
}

export function VehicleFields({
  initial,
  photos,
  setPhotos,
  showStatus,
}: {
  initial?: Vehicle;
  photos: string[];
  setPhotos: React.Dispatch<React.SetStateAction<string[]>>;
  showStatus?: boolean;
}) {
  const { t } = useI18n();

  async function onPhotosChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []).filter((file) => file.type.startsWith("image/"));
    event.target.value = "";
    const compressed = await Promise.all(files.map((file) => compressImageFile(file)));
    setPhotos((prev) => [...prev, ...compressed.filter(Boolean)]);
  }

  return (
    <div className="grid min-w-0 gap-4">
      <input name="brand" required defaultValue={initial?.brand} placeholder={t.table.brand} className={fieldClass} />
      <input name="model" required defaultValue={initial?.model} placeholder={t.table.model} className={fieldClass} />
      <input name="plate" required defaultValue={initial?.plate} placeholder={t.table.plate} className={fieldClass} />
      <input name="category" defaultValue={initial?.category} placeholder={t.table.category} className={fieldClass} />

      <div className="grid grid-cols-2 gap-3">
        <Labeled label={t.table.year}>
          <input
            name="year"
            type="number"
            min="1980"
            max="2100"
            step="1"
            required
            defaultValue={initial?.year ?? new Date().getFullYear()}
            placeholder={t.table.year}
            className={fieldClass}
          />
        </Labeled>
        <Labeled label={t.table.seats}>
          <input
            name="seats"
            type="number"
            min="1"
            max="60"
            step="1"
            required
            defaultValue={initial?.seats ?? 5}
            placeholder={t.table.seats}
            className={fieldClass}
          />
        </Labeled>
        <Labeled label={t.table.gearbox}>
          <select name="transmission" defaultValue={initial?.transmission ?? "auto"} className={fieldClass}>
            {TRANSMISSIONS.map((item) => (
              <option key={item} value={item}>
                {t.transmission[item]}
              </option>
            ))}
          </select>
        </Labeled>
        <Labeled label={t.table.fuelType}>
          <select name="fuel" defaultValue={initial?.fuel ?? "essence"} className={fieldClass}>
            {FUELS.map((item) => (
              <option key={item} value={item}>
                {t.fuel[item]}
              </option>
            ))}
          </select>
        </Labeled>
      </div>

      <Labeled label={t.table.color}>
        <input name="color" defaultValue={initial?.color} placeholder={t.table.color} className={fieldClass} />
      </Labeled>

      {showStatus ? (
        <Labeled label={t.table.status}>
          <select name="status" defaultValue={initial?.status ?? "available"} className={fieldClass}>
            {STATUSES.map((item) => (
              <option key={item} value={item}>
                {t.status[item]}
              </option>
            ))}
          </select>
        </Labeled>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Labeled label={t.table.insurance}>
          <input
            name="insuranceExpiresAt"
            type="date"
            defaultValue={initial?.insuranceExpiresAt || ""}
            className={fieldClass}
          />
        </Labeled>
        <Labeled label={t.table.oilChange}>
          <input
            name="oilChangeDueAt"
            type="date"
            defaultValue={initial?.oilChangeDueAt || ""}
            className={fieldClass}
          />
        </Labeled>
        <Labeled label={t.table.gearboxOil}>
          <input
            name="gearboxOilDueAt"
            type="date"
            defaultValue={initial?.gearboxOilDueAt || ""}
            className={fieldClass}
          />
        </Labeled>
      </div>

      <PriceInput name="price" label={t.table.price} required defaultValue={initial?.pricePerDay} />
      <PriceInput name="price7Days" label={t.table.price7Days} defaultValue={initial?.price7Days} />

      <div style={{ minWidth: 0, width: "100%", maxWidth: "100%" }}>
        <p className="mb-2 px-1 text-sm font-medium text-zinc-800 dark:text-zinc-100">{t.table.photos}</p>
        <div
          style={{ width: "100%", maxWidth: "100%", overflow: "hidden", boxSizing: "border-box" }}
          className="rounded-3xl border border-dashed border-zinc-300 bg-zinc-50 px-4 py-5 dark:border-zinc-700 dark:bg-zinc-950"
        >
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 text-center">
            <ImagePlus size={22} className="text-zinc-500" />
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-200">{t.table.photos}</span>
            <span className="text-xs text-zinc-500">{t.table.photosHint}</span>
            <span className="mt-1 rounded-full bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white dark:bg-white dark:text-zinc-950">
              {t.table.photos}
            </span>
            <input type="file" accept="image/*" multiple onChange={onPhotosChange} style={{ display: "none" }} />
          </label>
          {photos.length > 0 ? (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "center",
                gap: 8,
                width: "100%",
                maxWidth: "100%",
                marginTop: 16,
              }}
            >
              {photos.map((src, index) => (
                <div
                  key={`vehicle-photo-${index}`}
                  style={{
                    position: "relative",
                    width: 96,
                    height: 96,
                    flex: "0 0 96px",
                    overflow: "hidden",
                    borderRadius: 16,
                    backgroundImage: `url("${src}")`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setPhotos((prev) => prev.filter((_, photoIndex) => photoIndex !== index))}
                    className="absolute end-1 top-1 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white"
                    aria-label={t.admin.removePhoto}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
