import React from "react";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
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

  const isStaff = session.role === "SUPERADMIN" || session.role === "ADMIN";

  const rider = await prisma.rider.findFirst({
    where: {
      OR: [
        { userId: session.userId },
        ...(session.riderId ? [{ id: session.riderId }] : []),
      ],
    },
    select: { id: true, status: true, isActive: true },
  });

  const canWrite = isStaff || Boolean(rider && rider.status === "ACTIVO" && rider.isActive);

  if (!rider && !isStaff) {
    return (
      <EmptyState
        icon={<MapPin className="w-8 h-8 text-slate-400" />}
        title="Sin perfil de conductor activo"
        description="Tu cuenta no está vinculada a un registro de repartidor o mototaxista en Ivirgarzama."
      />
    );
  }

  return (
    <PlacesDirectory
      apiBase="/api/repartidor/places"
      staffMode={isStaff}
      canCreate={canWrite}
      readOnly={!canWrite}
      title="Mapa orientativo de Ivirgarzama"
      subtitle="Consulta negocios, mercados y puntos de referencia para llegar rápido a cada pedido. También puedes registrar lugares nuevos."
    />
  );
}
