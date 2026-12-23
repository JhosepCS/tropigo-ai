import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, assertRiderTripAccess, UnauthorizedError, ForbiddenError } from "@/lib/auth/rbac";
import { awardLoyaltyOnRideCompletionById, restoreRidePrizeOnCancellation } from "@/lib/loyalty/service";
import { notifyCustomerRideStatus } from "@/lib/whatsapp/notifications";
import { verifyPin } from "@/lib/security/pins";

const RIDE_STATUSES = [
  "CONDUCTOR_ASIGNADO",
  "EN_CURSO",
  "FINALIZADO",
  "CANCELADO",
];

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    const body = await req.json();
    const { rideId, status } = body;

    if (!rideId || !status) {
      return NextResponse.json({ error: "Faltan parámetros requeridos" }, { status: 400 });
    }

    if (!RIDE_STATUSES.includes(status)) {
      return NextResponse.json({ error: "Estado no válido." }, { status: 400 });
    }

    // Validación estricta en servidor: solo el mototaxista asignado o administradores/operadores pueden actualizar la carrera
    await assertRiderTripAccess(session.userId, rideId);

    const userWithRider = await prisma.user.findUnique({
      where: { id: session.userId },
      include: { riderProfile: true },
    });

    // Defensa en profundidad: un rider con sesión también debe dictar el PIN de
    // abordaje para iniciar el viaje. Staff (ADMIN/OPERATOR) puede resolver
    // excepciones desde el CRM sin PIN.
    const isRiderSession = Boolean(userWithRider?.riderProfile);
    if (status === "EN_CURSO" && isRiderSession) {
      const pinTarget = await prisma.rideTrip.findUnique({
        where: { id: rideId },
        select: { boardingPin: true },
      });
      const rawPin =
        typeof body?.pin === "string" || typeof body?.pin === "number"
          ? String(body.pin)
          : "";
      if (pinTarget?.boardingPin && !verifyPin(rawPin, pinTarget.boardingPin)) {
        return NextResponse.json(
          {
            error:
              "PIN de abordaje incorrecto. Pídeselo al pasajero antes de iniciar el viaje.",
          },
          { status: 400 }
        );
      }
    }

    const updateData: any = { status };
    if (userWithRider?.riderProfile) {
      updateData.assignedRiderId = userWithRider.riderProfile.id;
    }

    const ride = await prisma.rideTrip.update({
      where: { id: rideId },
      data: updateData,
    });

    if (status === "FINALIZADO") {
      try {
        await awardLoyaltyOnRideCompletionById(ride.id);
      } catch (loyaltyError) {
        console.error(
          "[Repartidor] No se pudo sumar el sello de fidelidad de la carrera:",
          loyaltyError
        );
      }
    }

    if (status === "FINALIZADO" || status === "CANCELADO") {
      if (ride.assignedRiderId) {
        await prisma.rider.update({
          where: { id: ride.assignedRiderId },
          data: {
            isAvailable: true,
            ...(status === "FINALIZADO"
              ? {
                  earnedBalance: {
                    increment:
                      Number(ride.fareAmount) + Number(ride.discountAmount || 0),
                  },
                }
              : {}),
          },
        });
      }
    }

    if (status === "CANCELADO") {
      try {
        await restoreRidePrizeOnCancellation(ride.id);
      } catch (loyaltyError) {
        console.error(
          "[Repartidor] No se pudo devolver el premio de la carrera:",
          loyaltyError
        );
      }
    }

    if (status === "CONDUCTOR_ASIGNADO" || status === "EN_CURSO" || status === "FINALIZADO" || status === "CANCELADO") {
      notifyCustomerRideStatus(
        ride.id,
        status as "CONDUCTOR_ASIGNADO" | "EN_CURSO" | "FINALIZADO" | "CANCELADO"
      ).catch(() => {});
    }

    return NextResponse.json({ success: true, ride });
  } catch (err: any) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    console.error("Error al actualizar estado de carrera:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
