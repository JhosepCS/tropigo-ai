import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/auth/session";
import type { MapPlaceActor } from "./places";

export const RIDER_MAP_ROLES = [
  "RIDER",
  "MOTOTAXISTA",
  "ADMIN",
  "SUPERADMIN",
] as const;

/**
 * Identifica al conductor detrás de su sesión. Un admin/superadmin puede
 * supervisar y moderar el directorio aunque no tenga ficha de repartidor.
 */
export async function riderActorFromSession(session: SessionPayload): Promise<{
  actor: MapPlaceActor;
  canWrite: boolean;
}> {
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
  const riderCanWrite = Boolean(
    rider && rider.status === "ACTIVO" && rider.isActive
  );
  return {
    actor: {
      riderId: rider?.id ?? null,
      userId: session.userId,
      isStaff,
    },
    canWrite: isStaff || riderCanWrite,
  };
}

/**
 * Identifica al conductor por el token personal de su enlace de WhatsApp.
 * Devuelve null si el enlace ya no existe.
 */
export async function tokenRiderActor(token: string): Promise<{
  actor: MapPlaceActor;
  canWrite: boolean;
} | null> {
  const rider = await prisma.rider.findUnique({
    where: { accessToken: token },
    select: { id: true, status: true, isActive: true },
  });
  if (!rider) return null;
  return {
    actor: { riderId: rider.id },
    canWrite: rider.status === "ACTIVO" && rider.isActive,
  };
}
