import React from "react";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth/session";
import { riderActorFromSession } from "@/lib/map/access";
import { listMapPlaces } from "@/lib/map/place-service";
import { PlacesDirectory } from "@/components/map/places-directory";
import { EmptyState } from "@/components/ui/empty-state";
import { MapPin } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mapa orientativo · TropiGO Driver",
  description:
    "Negocios, mercados y puntos de referencia de Ivirgarzama con ubicación, horarios y contacto.",
};

export default async function RiderMapaPage() {
  const session = await getSession();
  if (!session?.userId) return null;

  const access = await riderActorFromSession(session);
  const isStaff = Boolean(access.actor.isStaff);
  const canWrite = access.canWrite;

  if (!access.actor.riderId && !isStaff) {
    return (
      <EmptyState
        icon={<MapPin className="w-8 h-8 text-slate-400" />}
        title="Sin perfil de conductor activo"
        description="Tu cuenta no está vinculada a un registro de repartidor o mototaxista en Ivirgarzama."
      />
    );
  }

  // El servidor entrega el directorio ya listo: en baja señal la primera
  // pintura no espera un fetch extra. Si falla, el cliente usa caché local.
  const initialPlaces = await listMapPlaces(access.actor, {
    includeInactive: isStaff,
  }).catch(() => undefined);

  return (
    <PlacesDirectory
      apiBase="/api/repartidor/places"
      staffMode={isStaff}
      canCreate={canWrite}
      readOnly={!canWrite}
      initialPlaces={initialPlaces}
      title="Mapa orientativo de Ivirgarzama"
      subtitle="Consulta negocios, mercados y puntos de referencia para llegar rápido a cada pedido. También puedes registrar lugares nuevos."
    />
  );
}
