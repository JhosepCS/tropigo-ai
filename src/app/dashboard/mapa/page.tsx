import React from "react";
import type { Metadata } from "next";
import { PlacesDirectory } from "@/components/map/places-directory";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mapa y directorio · TropiGO",
  description:
    "Directorio de negocios, mercados y puntos de referencia de Ivirgarzama que ven los conductores.",
};

export default function DashboardMapaPage() {
  return (
    <PlacesDirectory
      apiBase="/api/admin/map-places"
      staffMode
      title="Mapa y directorio de Ivirgarzama"
      subtitle="Registra, corrige y modera los negocios, mercados y puntos de referencia que ven los conductores en su mapa orientativo."
    />
  );
}
