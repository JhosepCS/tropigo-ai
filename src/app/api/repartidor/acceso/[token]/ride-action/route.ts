import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, clearRateLimit } from "@/lib/auth/rate-limit";
import { awardLoyaltyOnRideCompletionById } from "@/lib/loyalty/service";
import { accessRideSelect, serializeAccessRide } from "@/lib/rides/access";
import { rideMatchesRiderVehicle } from "@/lib/rides/vehicle";
import { RIDE_OFFER_LEAD_MINUTES } from "@/lib/scheduling/bolivia";
import { verifyPin } from "@/lib/security/pins";
import { notifyCustomerRideStatus } from "@/lib/whatsapp/notifications";

export const dynamic = "force-dynamic";

const ACTIONS = ["accept", "start", "finish"] as const;
type RideAction = (typeof ACTIONS)[number];

/**
 * POST /api/repartidor/acceso/[token]/ride-action
 *
 * El conductor toma una carrera ofrecida, la inicia al recoger al pasajero y
 * la finaliza al dejarlo en su destino. El token es la credencial; cada paso
 * usa un CAS en la base para que dos conductores no tomen la misma carrera.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;

    const rider = await prisma.rider.findUnique({
      where: { accessToken: token },
      select: {
        id: true,
        name: true,
        isActive: true,
        status: true,
        isAvailable: true,
        vehicleType: true,
      },
    });

    if (!rider) {
      return NextResponse.json(
        { error: "Enlace no válido." },
        { status: 404 }
      );
    }
    if (!rider.isActive || rider.status !== "ACTIVO") {
      return NextResponse.json(
        { error: "Tu cuenta está en pausa o todavía no está aprobada." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rideId = String(body?.rideId || "").trim();
    const action = String(body?.action || "").trim() as RideAction;

    if (!rideId || !ACTIONS.includes(action)) {
      return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
    }

    const ride = await prisma.rideTrip.findUnique({
      where: { id: rideId },
      select: {
        id: true,
        tripNumber: true,
        status: true,
        assignedRiderId: true,
        vehicleType: true,
        fareAmount: true,
        discountAmount: true,
        scheduledFor: true,
        boardingPin: true,
      },
    });

    if (!ride) {
      return NextResponse.json(
        { error: "La carrera ya no existe." },
        { status: 404 }
      );
    }

    if (action === "accept") {
      if (ride.status !== "SOLICITADO" || ride.assignedRiderId) {
        return NextResponse.json(
          { error: "Otra persona tomó esta carrera. Actualiza la lista." },
          { status: 409 }
        );
      }
      if (
        ride.scheduledFor &&
        ride.scheduledFor.getTime() >
          Date.now() + RIDE_OFFER_LEAD_MINUTES * 60_000
      ) {
        return NextResponse.json(
          {
            error:
              "Esta carrera está programada para más tarde. Aparecerá para tomarla cuando falten 30 minutos.",
            code: "RIDE_NOT_OPEN",
          },
          { status: 409 }
        );
      }
      if (!rideMatchesRiderVehicle(rider.vehicleType, ride.vehicleType)) {
        return NextResponse.json(
          { error: "Esta carrera es para otro tipo de vehículo." },
          { status: 403 }
        );
      }
      if (!rider.isAvailable) {
        return NextResponse.json(
          { error: "Termina tu servicio actual antes de tomar otra carrera." },
          { status: 409 }
        );
      }

      const claimed = await prisma.$transaction(
        async (tx) => {
          // CAS del conductor: si dos ofertas se aceptan al mismo tiempo, solo
          // una encuentra al conductor libre. La otra vuelve a intentarlo.
          const riderFree = await tx.rider.updateMany({
            where: { id: rider.id, isAvailable: true },
            data: { isAvailable: false, totalRides: { increment: 1 } },
          });
          if (riderFree.count !== 1) {
            throw new Error("RIDER_BUSY");
          }

          // CAS de la carrera: la primera aceptación gana.
          const updated = await tx.rideTrip.updateMany({
            where: {
              id: rideId,
              status: "SOLICITADO",
              assignedRiderId: null,
            },
            data: {
              assignedRiderId: rider.id,
              status: "CONDUCTOR_ASIGNADO",
            },
          });

          // Si otra persona ganó, se revierte también el cambio del conductor.
          if (updated.count !== 1) {
            throw new Error("RIDE_ALREADY_TAKEN");
          }

          await tx.rideStatusHistory.create({
            data: {
              rideTripId: rideId,
              toStatus: "CONDUCTOR_ASIGNADO",
              comment: `${rider.name} aceptó la carrera desde su panel`,
            },
          });

          await tx.activityLog.create({
            data: {
              action: "RIDER_ACCEPTED_RIDE",
              entityName: "RideTrip",
              entityId: rideId,
              provider: "access_link",
              channel: "system",
              status: "success",
              detailsJson: JSON.stringify({
                tripNumber: ride.tripNumber,
                riderId: rider.id,
                riderName: rider.name,
              }),
            },
          });

          return tx.rideTrip.findUnique({
            where: { id: rideId },
            select: accessRideSelect,
          });
        },
        { timeout: 20000, maxWait: 10000 }
      ).catch((transactionError) => {
        if (transactionError instanceof Error) {
          if (transactionError.message === "RIDE_ALREADY_TAKEN") {
            return null;
          }
          if (transactionError.message === "RIDER_BUSY") {
            throw new Error("RIDER_BUSY");
          }
        }
        throw transactionError;
      });

      if (!claimed) {
        return NextResponse.json(
          { error: "Otra persona tomó esta carrera. Actualiza la lista." },
          { status: 409 }
        );
      }

      notifyCustomerRideStatus(ride.id, "CONDUCTOR_ASIGNADO").catch(() => {});

      return NextResponse.json({
        success: true,
        ride: serializeAccessRide(claimed),
      });
    }

    if (action === "start") {
      if (
        ride.scheduledFor &&
        ride.scheduledFor.getTime() > Date.now() + 20 * 60_000
      ) {
        return NextResponse.json(
          {
            error:
              "Aún no es la hora de esta carrera programada. Puedes abordar al pasajero desde 20 minutos antes.",
            code: "RIDE_TOO_EARLY",
          },
          { status: 409 }
        );
      }

      if (ride.boardingPin) {
        const limitKey = `${rider.id}:${rideId}`;
        const limit = checkRateLimit({
          scope: "rider-boarding-pin",
          req,
          identifier: limitKey,
          limit: 8,
          windowMs: 10 * 60 * 1000,
        });
        if (!limit.allowed) {
          return NextResponse.json(
            {
              error: "Demasiados intentos de PIN. Espera unos minutos e intenta de nuevo.",
            },
            { status: 429 }
          );
        }
        if (!verifyPin(body?.pin, ride.boardingPin)) {
          return NextResponse.json(
            {
              error:
                "PIN de abordaje incorrecto. Pídeselo al pasajero antes de iniciar el viaje.",
              code: "INVALID_BOARDING_PIN",
            },
            { status: 400 }
          );
        }
        clearRateLimit({
          scope: "rider-boarding-pin",
          req,
          identifier: limitKey,
        });
      }

      const updated = await prisma.rideTrip.updateMany({
        where: {
          id: rideId,
          assignedRiderId: rider.id,
          status: "CONDUCTOR_ASIGNADO",
        },
        data: { status: "EN_CURSO" },
      });

      if (updated.count !== 1) {
        return NextResponse.json(
          { error: "La carrera cambió de estado. Actualiza la lista." },
          { status: 409 }
        );
      }

      await prisma.rideStatusHistory.create({
        data: {
          rideTripId: rideId,
          toStatus: "EN_CURSO",
          comment: "El conductor recogió al pasajero",
        },
      });

      notifyCustomerRideStatus(ride.id, "EN_CURSO").catch(() => {});

      return NextResponse.json({ success: true, status: "EN_CURSO" });
    }

    // finish
    const updated = await prisma.rideTrip.updateMany({
      where: {
        id: rideId,
        assignedRiderId: rider.id,
        status: "EN_CURSO",
      },
      data: { status: "FINALIZADO" },
    });

    if (updated.count !== 1) {
      return NextResponse.json(
        { error: "La carrera cambió de estado. Actualiza la lista." },
        { status: 409 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.rider.update({
        where: { id: rider.id },
        data: {
          isAvailable: true,
          earnedBalance: {
            increment: Number(ride.fareAmount) + Number(ride.discountAmount || 0),
          },
        },
      });
      await tx.rideStatusHistory.create({
        data: {
          rideTripId: rideId,
          toStatus: "FINALIZADO",
          comment: "Carrera finalizada por el conductor",
        },
      });
      await tx.activityLog.create({
        data: {
          action: "RIDER_FINISHED_RIDE",
          entityName: "RideTrip",
          entityId: rideId,
          provider: "access_link",
          channel: "system",
          status: "success",
          detailsJson: JSON.stringify({
            tripNumber: ride.tripNumber,
            riderId: rider.id,
          }),
        },
      });
    });

    try {
      await awardLoyaltyOnRideCompletionById(ride.id);
    } catch (loyaltyError) {
      console.error(
        "[RiderAccessRide] No se pudo sumar el sello de fidelidad:",
        loyaltyError
      );
    }

    notifyCustomerRideStatus(ride.id, "FINALIZADO").catch(() => {});

    return NextResponse.json({ success: true, status: "FINALIZADO" });
  } catch (error: any) {
    if (error?.message === "RIDER_BUSY") {
      return NextResponse.json(
        { error: "Termina tu servicio actual antes de tomar otra carrera." },
        { status: 409 }
      );
    }
    console.error("[RiderAccessRide] Error:", error);
    return NextResponse.json(
      { error: "No se pudo actualizar la carrera. Intenta de nuevo." },
      { status: 500 }
    );
  }
}
