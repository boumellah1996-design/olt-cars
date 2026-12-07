"use client";

import { useEffect } from "react";
import { HeroSearch } from "@/components/frontend/HeroSearch";
import { PublicLayout } from "@/components/frontend/PublicLayout";
import { VehicleGrid } from "@/components/frontend/VehicleGrid";
import { HERO_IMAGE } from "lib/data";
import { hydrateFleet } from "lib/fleet";
import type { Vehicle } from "lib/types";

export function HomePageClient({ initialVehicles }: { initialVehicles: Vehicle[] }) {
  useEffect(() => {
    hydrateFleet(initialVehicles);
  }, [initialVehicles]);

  return (
    <PublicLayout>
      <section className="relative flex min-h-[560px] items-center bg-zinc-950 sm:min-h-[640px]">
        <div className="absolute inset-0 overflow-hidden">
          <img src={HERO_IMAGE} alt="" className="h-full w-full object-cover opacity-80" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.15)_0%,rgba(0,0,0,0.55)_60%,rgba(0,0,0,0.85)_100%)]" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/10 to-black/80" />
        </div>
        <div className="relative mx-auto w-full max-w-6xl px-4 py-24 sm:py-32">
          <HeroSearch />
        </div>
      </section>
      <VehicleGrid initialVehicles={initialVehicles} />
    </PublicLayout>
  );
}
