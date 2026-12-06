"use client";

import { FormEvent, useEffect, useState } from "react";
import { FALLBACK_VEHICLE_IMAGE } from "lib/images";
import { readVehicleForm, VehicleFields } from "./VehicleFields";
import { useI18n } from "lib/i18n";
import { useStore } from "lib/store";

const fieldClass =
  "h-11 w-full rounded-full border border-zinc-200 px-4 text-sm dark:border-zinc-700 dark:bg-zinc-950";

export function AddModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const { addClient, addVehicle, addExpense, addPayment } = useStore();
  const [kind, setKind] = useState<"client" | "vehicle" | "expense" | "payment">("client");
  const [photos, setPhotos] = useState<string[]>([]);

  useEffect(() => {
    if (!open) setPhotos([]);
  }, [open]);

  if (!open) return null;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (kind === "client") {
      addClient({
        name: String(data.get("name") || ""),
        email: String(data.get("email") || ""),
        phone: String(data.get("phone") || ""),
        license: String(data.get("license") || ""),
      });
    }
    if (kind === "vehicle") {
      addVehicle({ ...readVehicleForm(data, photos, FALLBACK_VEHICLE_IMAGE), status: "available" });
    }
    if (kind === "expense") {
      addExpense({
        category: String(data.get("category") || t.admin.misc),
        amount: Number(data.get("amount") || 0),
        at: new Date().toISOString(),
        note: String(data.get("note") || ""),
      });
    }
    if (kind === "payment") {
      addPayment({
        clientName: String(data.get("client") || ""),
        amount: Number(data.get("amount") || 0),
        method: "cash",
        at: new Date().toISOString(),
        note: String(data.get("note") || ""),
      });
    }
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
      <form
        onSubmit={onSubmit}
        className="max-h-[90vh] w-full max-w-lg overflow-x-hidden overflow-y-auto rounded-3xl bg-white p-6 shadow-card dark:bg-zinc-900"
      >
        <div className="mb-4 flex flex-wrap gap-2">
          {(["client", "vehicle", "expense", "payment"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setKind(item)}
              className={`rounded-full px-3 py-1.5 text-sm ${kind === item ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950" : "bg-zinc-100 dark:bg-zinc-800"}`}
            >
              {item === "client" ? t.admin.clients : item === "vehicle" ? t.admin.vehicles : item === "expense" ? t.admin.expenses : t.admin.payments}
            </button>
          ))}
        </div>

        {kind === "client" && (
          <div className="grid gap-3">
            <input name="name" required placeholder={t.booking.name} className={fieldClass} />
            <input name="phone" required placeholder={t.table.phone} className={fieldClass} />
            <input name="email" placeholder={t.booking.email} className={fieldClass} />
            <input name="license" placeholder={t.table.license} className={fieldClass} />
          </div>
        )}

        {kind === "vehicle" ? <VehicleFields photos={photos} setPhotos={setPhotos} /> : null}

        {(kind === "expense" || kind === "payment") && (
          <div className="grid gap-3">
            {kind === "payment" && <input name="client" required placeholder={t.table.client} className={fieldClass} />}
            {kind === "expense" && <input name="category" required placeholder={t.table.category} className={fieldClass} />}
            <input name="amount" required type="number" placeholder={t.table.amount} className={fieldClass} />
            <input name="note" placeholder={t.table.note} className={fieldClass} />
          </div>
        )}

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
