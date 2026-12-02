import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { awardLoyaltyOnRideCompletionById, restoreRidePrizeOnCancellation } from "@/lib/loyalty/service";

export async function POST(req: NextRequest) {
  try {
    const { tripId, status } = await req.json();

    if (!tripId || !status) {
      return NextResponse.json(
        { error: "tripId y status son requeridos" },
        { status: 400 }
      );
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

    // Si se cancela, el premio de carrera vuelve a quedar pendiente.
    if (status === "CANCELADO") {
      try {
        await restoreRidePrizeOnCancellation(trip.id);
      } catch (loyaltyError) {
        console.error(
          "[Rides] No se pudo devolver el premio de la carrera:",
          loyaltyError
        );
      }
    }

    return NextResponse.json({ success: true, trip });
  } catch (error: any) {
    console.error("Error al actualizar carrera:", error);
    return NextResponse.json(
      { error: "Error al actualizar estado de carrera" },
      { status: 500 }
    );
  }
}
