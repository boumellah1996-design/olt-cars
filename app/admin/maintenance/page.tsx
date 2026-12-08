"use client";

import { FormEvent, useMemo, useState } from "react";
import { FileText, Pencil, Printer } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { StatusPill } from "@/components/admin/DataTable";
import { printVehicleContract } from "lib/contract-print";
import { getDeletedVehicleIds, updateFleet, useFleet } from "lib/fleet";
import { useI18n } from "lib/i18n";
import type { Vehicle } from "lib/types";
import { cn, dueStatus, formatDate, type DueTone } from "lib/utils";

const fieldClass =
  "h-11 w-full rounded-full border border-zinc-200 px-4 text-sm dark:border-zinc-700 dark:bg-zinc-950";

const toneClass: Record<DueTone, string> = {
  ok: "bg-emerald-50 text-emerald-700",
  soon: "bg-amber-50 text-amber-700",
  overdue: "bg-rose-50 text-rose-700",
  unset: "bg-zinc-100 text-zinc-600",
};

function DueBadge({
  value,
  labels,
  locale,
}: {
  value?: string;
  labels: { ok: string; soon: string; overdue: string; notSet: string };
  locale: "ar" | "fr" | "en" | "es";
}) {
  const tone = dueStatus(value);
  const label =
    tone === "ok" ? labels.ok : tone === "soon" ? labels.soon : tone === "overdue" ? labels.overdue : labels.notSet;
  return (
    <div className="space-y-1">
      <StatusPill label={label} tone={toneClass[tone]} />
      <p className="text-xs text-zinc-500">{value ? formatDate(value, locale) : "—"}</p>
    </div>
  );
}

function MaintenanceEditModal({ vehicle, onClose }: { vehicle: Vehicle; onClose: () => void }) {
  const { t } = useI18n();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (key: string) => {
      const value = String(data.get(key) || "").trim().slice(0, 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
    };
    updateFleet((current) =>
      current.map((item) =>
        item.id === vehicle.id
          ? {
              ...item,
              insuranceExpiresAt: read("insuranceExpiresAt"),
              oilChangeDueAt: read("oilChangeDueAt"),
              gearboxOilDueAt: read("gearboxOilDueAt"),
            }
          : item,
      ),
    );
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-card dark:bg-zinc-900"
      >
        <h2 className="mb-4 text-lg font-black">
          {t.actions.editMaintenance} — {vehicle.brand} {vehicle.model}
        </h2>
        <div className="grid gap-3">
          <label className="block">
            <span className="mb-1 block px-1 text-sm font-medium">{t.table.insurance}</span>
            <input
              name="insuranceExpiresAt"
              type="date"
              defaultValue={vehicle.insuranceExpiresAt || ""}
              className={fieldClass}
            />
          </label>
          <label className="block">
            <span className="mb-1 block px-1 text-sm font-medium">{t.table.oilChange}</span>
            <input
              name="oilChangeDueAt"
              type="date"
              defaultValue={vehicle.oilChangeDueAt || ""}
              className={fieldClass}
            />
          </label>
          <label className="block">
            <span className="mb-1 block px-1 text-sm font-medium">{t.table.gearboxOil}</span>
            <input
              name="gearboxOilDueAt"
              type="date"
              defaultValue={vehicle.gearboxOilDueAt || ""}
              className={fieldClass}
            />
          </label>
        </div>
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

export default function MaintenancePage() {
  const { t, locale } = useI18n();
  const { vehicles: live } = useFleet();
  const [editing, setEditing] = useState<Vehicle | null>(null);

  const vehicles = useMemo(() => {
    const deleted = new Set(getDeletedVehicleIds());
    return live.filter((item) => !deleted.has(item.id));
  }, [live]);

  const dueLabels = {
    ok: t.table.ok,
    soon: t.table.soon,
    overdue: t.table.overdue,
    notSet: t.table.notSet,
  };

  function onPrint(vehicle: Vehicle) {
    printVehicleContract(
      vehicle,
      {
        title: t.table.contractTitle,
        vehicle: t.table.vehicle,
        plate: t.table.plate,
        year: t.table.year,
        color: t.table.color,
        category: t.table.category,
        insurance: t.table.insurance,
        oilChange: t.table.oilChange,
        gearboxOil: t.table.gearboxOil,
        client: t.table.client,
        phone: t.table.phone,
        start: t.hero.start,
        end: t.hero.end,
        signatureAgency: t.table.signatureAgency,
        signatureClient: t.table.signatureClient,
        printedAt: t.table.printedAt,
      },
      locale,
    );
  }

  return (
    <AdminShell title={t.admin.maintenance}>
      <div className="mb-6">
        <h1 className="text-2xl font-black">{t.admin.maintenance}</h1>
        <p className="mt-1 text-sm text-zinc-500">{t.admin.maintenanceSub}</p>
      </div>

      {vehicles.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-zinc-500 shadow-soft dark:bg-zinc-900">
          {t.admin.vehicles}
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {vehicles.map((vehicle) => {
            const worst = [vehicle.insuranceExpiresAt, vehicle.oilChangeDueAt, vehicle.gearboxOilDueAt]
              .map((value) => dueStatus(value))
              .sort((a, b) => {
                const rank = { overdue: 0, soon: 1, unset: 2, ok: 3 };
                return rank[a] - rank[b];
              })[0];

            return (
              <article
                key={vehicle.id}
                className={cn(
                  "rounded-2xl bg-white p-5 shadow-soft ring-1 ring-zinc-100 dark:bg-zinc-900 dark:ring-zinc-800",
                  worst === "overdue" && "ring-rose-200 dark:ring-rose-900/50",
                  worst === "soon" && "ring-amber-200 dark:ring-amber-900/40",
                )}
              >
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="h-14 w-14 shrink-0 rounded-2xl bg-cover bg-center"
                      style={{ backgroundImage: `url("${vehicle.image}")` }}
                    />
                    <div>
                      <h2 className="text-lg font-black">
                        {vehicle.brand} {vehicle.model}
                      </h2>
                      <p className="text-sm text-zinc-500">
                        {vehicle.plate} · {vehicle.year}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(vehicle)}
                      className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100"
                    >
                      <Pencil size={14} />
                      {t.actions.editMaintenance}
                    </button>
                    <button
                      type="button"
                      onClick={() => onPrint(vehicle)}
                      className="inline-flex items-center gap-1 rounded-full bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-zinc-950"
                    >
                      <Printer size={14} />
                      {t.actions.printContract}
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <p className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                      <FileText size={12} /> {t.table.insurance}
                    </p>
                    <DueBadge value={vehicle.insuranceExpiresAt} labels={dueLabels} locale={locale} />
                  </div>
                  <div>
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                      {t.table.oilChange}
                    </p>
                    <DueBadge value={vehicle.oilChangeDueAt} labels={dueLabels} locale={locale} />
                  </div>
                  <div>
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                      {t.table.gearboxOil}
                    </p>
                    <DueBadge value={vehicle.gearboxOilDueAt} labels={dueLabels} locale={locale} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editing ? (
        <MaintenanceEditModal key={editing.id} vehicle={editing} onClose={() => setEditing(null)} />
      ) : null}
    </AdminShell>
  );
}
