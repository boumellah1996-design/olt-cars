"use client";

import { FormEvent, useState } from "react";
import { FALLBACK_VEHICLE_IMAGE } from "lib/images";
import { normalizeVehicle, updateFleet } from "lib/fleet";
import { useI18n } from "lib/i18n";
import type { Vehicle } from "lib/types";
import { readVehicleForm, VehicleFields } from "./VehicleFields";

export function EditVehicleModal({ vehicle, onClose }: { vehicle: Vehicle; onClose: () => void }) {
  const { t } = useI18n();
  const [photos, setPhotos] = useState<string[]>(() => {
    const gallery = vehicle.images?.length ? vehicle.images : [vehicle.image];
    return gallery.filter((src) => src && src !== FALLBACK_VEHICLE_IMAGE);
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = readVehicleForm(new FormData(event.currentTarget), photos, FALLBACK_VEHICLE_IMAGE);
    const updated = normalizeVehicle({ ...vehicle, ...values, id: vehicle.id });
    updateFleet((current) => current.map((item) => (item.id === vehicle.id ? updated : item)));
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
      <form
        onSubmit={onSubmit}
        className="max-h-[90vh] w-full max-w-lg overflow-x-hidden overflow-y-auto rounded-3xl bg-white p-6 shadow-card dark:bg-zinc-900"
      >
        <h2 className="mb-4 text-lg font-black">
          {t.actions.editVehicle} — {vehicle.brand} {vehicle.model}
        </h2>
        <VehicleFields initial={vehicle} photos={photos} setPhotos={setPhotos} showStatus />
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm">
            {t.actions.close}
          </button>
          <button type="submit" className="rounded-full bg-brand-yellow px-4 py-2 text-sm font-semibold">
            {t.actions.save}
          </button>
        </div>
      </form>
    </div>
  );
}
