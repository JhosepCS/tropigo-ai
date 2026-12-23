import React from "react";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth/session";
import { listMapPlaces } from "@/lib/map/place-service";
import type { MapPlaceDTO } from "@/lib/map/places";
import { PlacesDirectory } from "@/components/map/places-directory";

export const dynamic = "force-dynamic";

// Mismos roles que autoriza `/api/admin/map-places` (OPS_ROLES).
const MAP_DASHBOARD_ROLES = ["SUPERADMIN", "ADMIN", "OPERATOR"];

export const metadata: Metadata = {
  title: "Mapa y directorio · TropiGO",
  description:
    "Directorio de negocios, mercados y puntos de referencia de Ivirgarzama que ven los conductores.",
};

export default async function DashboardMapaPage() {
  const session = await getSession();
  let initialPlaces: MapPlaceDTO[] | undefined;
  if (session?.userId && MAP_DASHBOARD_ROLES.includes(session.role)) {
    initialPlaces = await listMapPlaces(
      { userId: session.userId, isStaff: true },
      { includeInactive: true }
    ).catch(() => undefined);
  }

  return (
    <PlacesDirectory
      apiBase="/api/admin/map-places"
      staffMode
      initialPlaces={initialPlaces}
      title="Mapa y directorio de Ivirgarzama"
      subtitle="Registra, corrige y modera los negocios, mercados y puntos de referencia que ven los conductores en su mapa orientativo."
    />
  );
}
