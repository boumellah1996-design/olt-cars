import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { deleteVehicle, fleetStoreMode, getFleetSnapshot, replaceVehicles } from "lib/fleet-server";
import { FALLBACK_VEHICLE_IMAGE } from "lib/images";
import type { Vehicle } from "lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

const NO_STORE = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  "Pragma": "no-cache",
  "Expires": "0",
};

function purgeVehicleCaches() {
  revalidatePath("/", "layout");
  revalidatePath("/vehicles", "layout");
  revalidatePath("/vehicles", "page");
  revalidatePath("/booking", "layout");
  revalidatePath("/admin/vehicles", "layout");
}

const MAX_IMAGE_CHARS = 120000;

function usableImage(src: string | undefined) {
  return typeof src === "string" && src.length > 0 && src.length <= MAX_IMAGE_CHARS ? src : "";
}

function slimVehicle(item: Vehicle): Vehicle {
  const gallery = (item.images || []).map((src) => usableImage(src)).filter(Boolean).slice(0, 3);
  const image = usableImage(item.image) || gallery[0] || FALLBACK_VEHICLE_IMAGE;
  return {
    ...item,
    image,
    images: gallery.length ? gallery : undefined,
  };
}

export async function GET() {
  const snapshot = await getFleetSnapshot();
  return NextResponse.json(
    { ...snapshot, store: fleetStoreMode() },
    { headers: NO_STORE },
  );
}

export async function PUT(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid fleet payload" }, { status: 400, headers: NO_STORE });
  }

  const vehicles = Array.isArray(body)
    ? (body as Vehicle[])
    : Array.isArray((body as { vehicles?: Vehicle[] })?.vehicles)
      ? (body as { vehicles: Vehicle[] }).vehicles
      : null;
  if (!vehicles) {
    return NextResponse.json({ error: "Invalid fleet payload" }, { status: 400, headers: NO_STORE });
  }

  const deletedIds = Array.isArray((body as { deletedIds?: string[] })?.deletedIds)
    ? (body as { deletedIds: string[] }).deletedIds
    : undefined;
  const revision = Number((body as { revision?: number })?.revision) || undefined;

  const saved = await replaceVehicles(
    vehicles
      .filter((item) => item && typeof item.id === "string" && item.brand && item.model)
      .map(slimVehicle),
    deletedIds,
    revision,
  );
  purgeVehicleCaches();
  return NextResponse.json({ ...saved, store: fleetStoreMode() }, { headers: NO_STORE });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing vehicle id" }, { status: 400, headers: NO_STORE });
  }
  const saved = await deleteVehicle(id);
  purgeVehicleCaches();
  return NextResponse.json({ ...saved, store: fleetStoreMode() }, { headers: NO_STORE });
}
