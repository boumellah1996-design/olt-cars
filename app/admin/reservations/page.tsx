"use client";

import { useEffect } from "react";
import { MapPin, MessageCircle, Trash2 } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { DataTable, StatusPill } from "@/components/admin/DataTable";
import { useI18n } from "lib/i18n";
import { pullRemoteReservations } from "lib/ops";
import { useStore } from "lib/store";
import { formatDA, formatDateTime, vehicleLabel } from "lib/utils";

// Local Algerian numbers (0XXXXXXXXX) need the 213 country code for wa.me.
function whatsappLink(phone: string) {
  const digits = phone.replace(/\D/g, "");
  const international = digits.startsWith("0") ? `213${digits.slice(1)}` : digits;
  return `https://wa.me/${international}`;
}

export default function ReservationsPage() {
  const { t, locale } = useI18n();
  const { state, confirmReservation, cancelReservation, convertReservation, deleteReservation } = useStore();

  useEffect(() => {
    void pullRemoteReservations(true);
    const timer = window.setInterval(() => {
      void pullRemoteReservations();
    }, 12000);
    return () => window.clearInterval(timer);
  }, []);

  function onDelete(id: string, label: string) {
    if (!window.confirm(`${t.actions.deleteReservationConfirm}\n${label}`)) return;
    deleteReservation(id);
  }

  const tone: Record<string, string> = {
    pending: "bg-amber-50 text-amber-700",
    confirmed: "bg-sky-50 text-sky-700",
    cancelled: "bg-zinc-100 text-zinc-600",
    converted: "bg-emerald-50 text-emerald-700",
  };

  return (
    <AdminShell title={t.admin.reservations}>
      <h1 className="mb-5 text-2xl font-black">{t.admin.reservations}</h1>
      <DataTable
        headers={[t.table.code, t.table.client, t.table.vehicle, t.table.dates, t.table.amount, t.table.status, t.table.actions]}
        rows={state.reservations.map((item) => [
          item.code,
          <div key={`${item.id}-c`}>
            <p>{item.clientName}</p>
            <p className="text-xs text-zinc-400">{item.clientPhone}</p>
            {item.clientWhatsapp ? (
              <a
                href={whatsappLink(item.clientWhatsapp)}
                target="_blank"
                rel="noreferrer"
                className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
              >
                <MessageCircle size={12} />
                {item.clientWhatsapp}
              </a>
            ) : null}
          </div>,
          <div key={`${item.id}-v`}>
            <p>{vehicleLabel(state.vehicles.find((v) => v.id === item.vehicleId))}</p>
            {item.location ? (
              <p className="flex max-w-[220px] items-start gap-1 text-xs text-zinc-400">
                <MapPin size={12} className="mt-0.5 shrink-0" />
                <span>
                  {t.hero[item.pickupType] ?? item.pickupType} · {item.location}
                </span>
              </p>
            ) : null}
          </div>,
          `${formatDateTime(item.startAt, locale)} → ${formatDateTime(item.endAt, locale)}`,
          formatDA(item.total, locale),
          <StatusPill key={`${item.id}-s`} label={t.status[item.status]} tone={tone[item.status]} />,
          <div key={`${item.id}-a`} className="flex flex-wrap items-center gap-2">
            {item.status === "pending" && (
              <button type="button" onClick={() => confirmReservation(item.id)} className="text-xs font-semibold text-sky-600">
                {t.actions.confirm}
              </button>
            )}
            {(item.status === "pending" || item.status === "confirmed") && (
              <button type="button" onClick={() => convertReservation(item.id)} className="text-xs font-semibold text-emerald-600">
                {t.actions.convert}
              </button>
            )}
            {item.status !== "cancelled" && item.status !== "converted" && (
              <button type="button" onClick={() => cancelReservation(item.id)} className="text-xs font-semibold text-rose-500">
                {t.actions.cancel}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDelete(item.id, `${item.code} · ${item.clientName}`)}
              className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-400"
            >
              <Trash2 size={14} />
              {t.actions.delete}
            </button>
          </div>,
        ])}
      />
    </AdminShell>
  );
}
