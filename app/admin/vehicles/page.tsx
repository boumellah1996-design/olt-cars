"use client";

import { Pencil, Trash2 } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { DataTable, StatusPill } from "@/components/admin/DataTable";
import { EditVehicleModal } from "@/components/admin/EditVehicleModal";
import type { Vehicle } from "lib/types";
import { getDeletedVehicleIds, removeFromFleet, useFleet } from "lib/fleet";
import { useI18n } from "lib/i18n";
import { formatDA } from "lib/utils";
import { useMemo, useState } from "react";

export default function AdminVehiclesPage() {
  const { t, locale } = useI18n();
  const { vehicles: live } = useFleet();
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const vehicles = useMemo(() => {
    const deleted = new Set(getDeletedVehicleIds());
    return live.filter((item) => !deleted.has(item.id));
  }, [live]);
  const tone: Record<string, string> = {
    available: "bg-emerald-50 text-emerald-700",
    rented: "bg-violet-50 text-violet-700",
    reserved: "bg-sky-50 text-sky-700",
    maintenance: "bg-amber-50 text-amber-700",
    unavailable: "bg-zinc-100 text-zinc-600",
  };

  function onDelete(id: string, label: string) {
    if (!window.confirm(`${t.actions.deleteConfirm}\n${label}`)) return;
    removeFromFleet(id);
  }

  return (
    <AdminShell title={t.admin.vehicles}>
      <h1 className="mb-5 text-2xl font-black">{t.admin.vehicles}</h1>
      <DataTable
        headers={[t.table.vehicle, t.table.plate, t.table.category, t.table.price, t.table.price7Days, t.table.status, t.table.actions]}
        rows={vehicles.map((item) => [
          `${item.brand} ${item.model}`,
          item.plate,
          item.category,
          formatDA(item.pricePerDay, locale),
          item.price7Days ? formatDA(item.price7Days, locale) : "—",
          <StatusPill key={item.id} label={t.status[item.status]} tone={tone[item.status]} />,
          <div key={`${item.id}-actions`} className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setEditing(item)}
              className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              <Pencil size={14} />
              {t.actions.edit}
            </button>
            <button
              type="button"
              onClick={() => onDelete(item.id, `${item.brand} ${item.model}`)}
              className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-400"
            >
              <Trash2 size={14} />
              {t.actions.delete}
            </button>
          </div>,
        ])}
      />
      {editing ? <EditVehicleModal key={editing.id} vehicle={editing} onClose={() => setEditing(null)} /> : null}
    </AdminShell>
  );
}
