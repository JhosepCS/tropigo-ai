import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, UnauthorizedError, ForbiddenError } from "@/lib/auth/rbac";
import { notifyCustomerRideStatus } from "@/lib/whatsapp/notifications";
import { awardLoyaltyOnRideCompletionById, restoreRidePrizeOnCancellation } from "@/lib/loyalty/service";

export async function POST(req: NextRequest) {
  try {
    await requirePermission("rides:dispatch");
    const { tripId, status } = await req.json();

    if (!tripId || !status) {
      return NextResponse.json(
        { error: "tripId y status son requeridos" },
        { status: 400 }
      );
    }

    if (
      !["CONDUCTOR_ASIGNADO", "EN_CURSO", "FINALIZADO", "CANCELADO"].includes(
        status
      )
    ) {
      return NextResponse.json({ error: "Estado no válido." }, { status: 400 });
    }

    const trip = await prisma.rideTrip.update({
      where: { id: tripId },
      data: { status },
      include: { assignedRider: true, customer: true },
    });

    // Si finalizó la carrera, liberar al conductor. El negocio absorbe el
    // descuento del premio: el rider cobra la tarifa completa.
    if (status === "FINALIZADO" && trip.assignedRiderId) {
      await prisma.rider.update({
        where: { id: trip.assignedRiderId },
        data: {
          isAvailable: true,
          earnedBalance: { increment: trip.fareAmount + trip.discountAmount },
        },
      });
    }

    // Si el programa cuenta carreras, sumar el sello de fidelidad.
    if (status === "FINALIZADO") {
      try {
        await awardLoyaltyOnRideCompletionById(trip.id);
      } catch (loyaltyError) {
        console.error(
          "[Rides] No se pudo sumar el sello de fidelidad de la carrera:",
          loyaltyError
        );
      }
    }

    // Si se cancela, el premio de carrera vuelve a quedar pendiente y el
    // conductor vuelve a quedar libre para recibir servicios.
    if (status === "CANCELADO") {
      if (trip.assignedRiderId) {
        await prisma.rider.update({
          where: { id: trip.assignedRiderId },
          data: { isAvailable: true },
        });
      }
      try {
        await restoreRidePrizeOnCancellation(trip.id);
      } catch (loyaltyError) {
        console.error(
          "[Rides] No se pudo devolver el premio de la carrera:",
          loyaltyError
        );
      }
    }

    if (status === "CONDUCTOR_ASIGNADO" || status === "EN_CURSO" || status === "FINALIZADO" || status === "CANCELADO") {
      notifyCustomerRideStatus(
        trip.id,
        status as "CONDUCTOR_ASIGNADO" | "EN_CURSO" | "FINALIZADO" | "CANCELADO"
      ).catch(() => {});
    }

    return NextResponse.json({ success: true, trip });
  } catch (error: any) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("Error al actualizar carrera:", error);
    return NextResponse.json(
      { error: "Error al actualizar estado de carrera" },
      { status: 500 }
    );
  }
}
