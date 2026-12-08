import { NextResponse } from "next/server";
import { deleteReservation, patchReservation, upsertReservation } from "lib/ops-server";
import type { Reservation } from "lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const body = (await request.json()) as Partial<Reservation>;
    const updated = body.id
      ? await upsertReservation({ ...(body as Reservation), id: params.id })
      : await patchReservation(params.id, body);
    if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "persist_failed" }, { status: 503 });
  }
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  try {
    await deleteReservation(params.id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "persist_failed" }, { status: 503 });
  }
}
