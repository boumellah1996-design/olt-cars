import { NextResponse } from "next/server";
import { createReservationIfFree, listDeletedReservationIds, listReservations } from "lib/ops-server";
import type { Reservation } from "lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" };

export async function GET(request: Request) {
  const reservations = await listReservations();
  if (new URL(request.url).searchParams.get("withDeleted") === "1") {
    return NextResponse.json({ reservations, deletedIds: await listDeletedReservationIds() }, { headers: NO_STORE });
  }
  return NextResponse.json(reservations, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const body = (await request.json()) as Partial<Reservation>;
  if (!body?.id || !body.code || !body.vehicleId) {
    return NextResponse.json({ error: "Invalid reservation" }, { status: 400, headers: NO_STORE });
  }
  const reservation: Reservation = {
    id: String(body.id),
    code: String(body.code),
    clientName: String(body.clientName || ""),
    clientPhone: String(body.clientPhone || ""),
    ...(body.clientWhatsapp ? { clientWhatsapp: String(body.clientWhatsapp) } : {}),
    clientEmail: String(body.clientEmail || ""),
    vehicleId: String(body.vehicleId),
    pickupType: body.pickupType === "airport" || body.pickupType === "delivery" ? body.pickupType : "agency",
    location: String(body.location || "Agence Principale"),
    startAt: String(body.startAt || new Date().toISOString()),
    endAt: String(body.endAt || new Date().toISOString()),
    status: body.status === "confirmed" || body.status === "cancelled" || body.status === "converted" ? body.status : "pending",
    total: Number(body.total) || 0,
    createdAt: String(body.createdAt || new Date().toISOString()),
  };
  try {
    const saved = await createReservationIfFree(reservation);
    if (!saved) {
      // Someone else already holds this car for those dates.
      return NextResponse.json({ error: "conflict" }, { status: 409, headers: NO_STORE });
    }
    return NextResponse.json(saved, { status: 201, headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "persist_failed";
    return NextResponse.json({ error: "persist_failed", message }, { status: 503, headers: NO_STORE });
  }
}
