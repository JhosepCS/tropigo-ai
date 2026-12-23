import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { findActiveZoneForQuery } from "@/lib/orders/order-service";
import {
  calculateRideFare,
  getRideFareConfig,
  normalizeVehicleType,
} from "@/lib/rides/fare";
import { consumeRidePrizeClaim } from "@/lib/loyalty/service";
import { getAppUrl } from "@/lib/app-url";
import { calcularDistanciaLineaRectaKm } from "@/lib/geo/distance";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSession } from "@/lib/auth/session";
import { formatBoliviaDateTime, parseScheduledAt } from "@/lib/scheduling/bolivia";
import { generateFourDigitPin, generateOpaqueToken } from "@/lib/security/pins";

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      passengerName,
      passengerPhone,
      originAddress,
      destinationAddress,
      vehicleType,
      originLat: rawOriginLat,
      originLng: rawOriginLng,
      destLat: rawDestLat,
      destLng: rawDestLng,
      passengerNotes,
      scheduledFor: rawScheduledFor,
      tipAmount: rawTipAmount,
      stops: rawStops,
    } = body;

    if (!passengerPhone || !originAddress || !destinationAddress) {
      return NextResponse.json(
        { error: "Datos incompletos para solicitar mototaxi" },
        { status: 400 }
      );
    }

    const schedule = parseScheduledAt(rawScheduledFor);
    if (!schedule.ok) {
      return NextResponse.json({ error: schedule.error }, { status: 400 });
    }
    const scheduledFor = schedule.date;

    const tipAmount =
      Math.round(Math.max(0, Math.min(50, Number(rawTipAmount) || 0)) * 2) / 2;

    // Hasta 2 paradas intermedias; son informativas para el conductor y no
    // cambian la tarifa ya cotizada.
    let stops: Array<{ address: string; lat?: number; lng?: number }> = [];
    if (Array.isArray(rawStops)) {
      stops = rawStops
        .slice(0, 2)
        .map((stop: Record<string, unknown>) => {
          const address = String(stop?.address || "").trim().slice(0, 160);
          const latRaw = Number(stop?.lat);
          const lngRaw = Number(stop?.lng);
          return {
            address,
            ...(Number.isFinite(latRaw) && stop?.lat != null ? { lat: latRaw } : {}),
            ...(Number.isFinite(lngRaw) && stop?.lng != null ? { lng: lngRaw } : {}),
          };
        })
        .filter((stop: { address: string }) => stop.address.length >= 3);
    }

    const rideWindowMs = 10 * 60 * 1000;
    const ipLimit = checkRateLimit({
      scope: "public-ride-ip",
      req,
      limit: 20,
      windowMs: rideWindowMs,
    });
    const phoneLimit = checkRateLimit({
      scope: "public-ride-phone",
      req,
      identifier: String(passengerPhone),
      limit: 5,
      windowMs: rideWindowMs,
    });
    if (!ipLimit.allowed || !phoneLimit.allowed) {
      const retryAfterSeconds = !ipLimit.allowed
        ? ipLimit.retryAfterSeconds
        : !phoneLimit.allowed
        ? phoneLimit.retryAfterSeconds
        : 60;
      return NextResponse.json(
        { error: "Demasiadas solicitudes de carrera. Espera unos minutos e inténtalo de nuevo." },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      );
    }

    // Solicitar una carrera exige sesión: el catálogo es libre, la acción no.
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        {
          error: "Inicia sesión o crea tu cuenta para solicitar tu mototaxi.",
          code: "UNAUTHORIZED",
        },
        { status: 401 }
      );
    }
    if (session.role !== "CUSTOMER" || !session.customerId) {
      return NextResponse.json(
        {
          error: "Los viajes se solicitan con una cuenta de cliente.",
          code: "CUSTOMER_ONLY",
        },
        { status: 403 }
      );
    }

    // La tarifa SIEMPRE se calcula en el servidor según distancia y tipo de servicio.
    const rawVehicleUpper = String(vehicleType || "MOTO").toUpperCase();
    const normalizedVehicle = normalizeVehicleType(vehicleType);
    const fareConfig = await getRideFareConfig();
    const [destinationZone, originZone] = await Promise.all([
      findActiveZoneForQuery(destinationAddress),
      findActiveZoneForQuery(originAddress),
    ]);

    const parsedOrigLat = Number.isFinite(Number(rawOriginLat)) ? Number(rawOriginLat) : null;
    const parsedOrigLng = Number.isFinite(Number(rawOriginLng)) ? Number(rawOriginLng) : null;
    const parsedDestLat = Number.isFinite(Number(rawDestLat)) ? Number(rawDestLat) : null;
    const parsedDestLng = Number.isFinite(Number(rawDestLng)) ? Number(rawDestLng) : null;

    let distanceKm: number | null = null;
    let zoneOrDistanceFare = destinationZone.zone?.baseRideCost;

    if (
      parsedOrigLat != null &&
      parsedOrigLng != null &&
      parsedDestLat != null &&
      parsedDestLng != null
    ) {
      const straight = calcularDistanciaLineaRectaKm(
        { latitude: parsedOrigLat, longitude: parsedOrigLng },
        { latitude: parsedDestLat, longitude: parsedDestLng }
      );
      distanceKm = Math.round(straight * 1.25 * 100) / 100;
      const extraKm = Math.max(0, distanceKm - 1.4);
      zoneOrDistanceFare = Math.max(
        fareConfig.minFare,
        Math.round(fareConfig.minFare + extraKm * 2.5)
      );
    }

    const fareBreakdown = calculateRideFare({
      zoneFare: zoneOrDistanceFare,
      vehicleType: normalizedVehicle,
      config: fareConfig,
    });

    // Ajuste de tarifa mínima para servicios multifunción especiales
    let computedFare = fareBreakdown.fare;
    if (rawVehicleUpper.includes("AUTO") || rawVehicleUpper.includes("TAXI")) {
      computedFare = Math.max(15, round2(computedFare + 5));
    } else if (rawVehicleUpper.includes("CARGA")) {
      computedFare = Math.max(30, round2(computedFare + 20));
    } else if (rawVehicleUpper.includes("GRUA")) {
      computedFare = Math.max(80, round2(computedFare + 70));
    } else {
      computedFare = Math.max(10, computedFare);
    }

    // 1. Obtener o crear cliente
    // 1. Cliente de la sesión: el viaje siempre pertenece a la cuenta
    //    autenticada (no se elige cliente por el teléfono del cuerpo).
    let customer = await prisma.customer.findUnique({
      where: { id: session.customerId },
    });

    if (!customer) {
      return NextResponse.json(
        {
          error: "Tu sesión de cliente expiró. Ingresa de nuevo para pedir tu viaje.",
          code: "CUSTOMER",
        },
        { status: 401 }
      );
    }

    customer = await prisma.customer.update({
      where: { id: customer.id },
      data: {
        name: String(passengerName || customer.name || "").slice(0, 80) || customer.name,
        totalRides: { increment: 1 },
      },
    });

    // 2. Generar correlativo VIAJE-XXXX
    const count = await prisma.rideTrip.count();
    const tripNumber = `VIAJE-${2000 + count + 1}`;

    // 3. Crear carrera en base de datos y aplicar el premio pendiente.
    const boardingPin = generateFourDigitPin();
    const sharedToken = generateOpaqueToken();
    const { trip, prize } = await prisma.$transaction(async (tx) => {
      const created = await tx.rideTrip.create({
        data: {
          tripNumber,
          customerId: customer.id,
          cityId: destinationZone.zone?.cityId || originZone.zone?.cityId || null,
          originZoneId: originZone.zone?.id || null,
          destZoneId: destinationZone.zone?.id || null,
          vehicleType: rawVehicleUpper || normalizedVehicle,
          originAddress,
          destinationAddress,
          originLat: parsedOrigLat,
          originLng: parsedOrigLng,
          destLat: parsedDestLat,
          destLng: parsedDestLng,
          distanceKm,
          passengerNotes: passengerNotes ? String(passengerNotes).slice(0, 300) : null,
          scheduledFor,
          boardingPin,
          sharedToken,
          tipAmount,
          stopsJson: stops.length ? JSON.stringify(stops) : null,
          fareAmount: computedFare,
          status: "SOLICITADO",
          paymentMethod: "EFECTIVO",
          paymentStatus: "PENDIENTE",
        },
      });

      const consumption = await consumeRidePrizeClaim(tx, {
        customerId: customer.id,
        rideId: created.id,
        tripNumber,
        fareAmount: computedFare,
      });

      if (!consumption.consumed) {
        return { trip: created, prize: null };
      }

      const finalFare = round2(
        Math.max(0, computedFare - consumption.discountAmount)
      );
      const updated = await tx.rideTrip.update({
        where: { id: created.id },
        data: {
          fareAmount: finalFare,
          discountAmount: consumption.discountAmount,
          loyaltyPrizeApplied: true,
          passengerNotes: consumption.priority
            ? "PRIORIDAD: carrera rápida ganada en la ruleta TropiGO"
            : created.passengerNotes,
        },
      });

      return { trip: updated, prize: consumption };
    });

    // 4. Registrar en ActivityLog
    await prisma.activityLog.create({
      data: {
        action: `Nueva carrera mototaxi solicitada: ${tripNumber}`,
        provider: "mototaxi_dispatch",
        channel: "webchat",
        status: "success",
        detailsJson: JSON.stringify({
          tripNumber,
          pasajero: passengerName,
          origen: originAddress,
          destino: destinationAddress,
          tarifa: fareBreakdown.fare,
          tarifaFinal: trip.fareAmount,
          descuentoPremio: trip.discountAmount,
          premioFidelidad: prize?.claim?.title || null,
          tarifaMinima: fareBreakdown.minimumFare,
          minimoAplicado: fareBreakdown.minimumApplied,
          zonaDestino: destinationZone.zone?.name || null,
        }),
      },
    });

    return NextResponse.json({
      success: true,
      tripNumber: trip.tripNumber,
      tripId: trip.id,
      fareAmount: trip.fareAmount,
      fareFormatted: `${trip.fareAmount.toFixed(2)} Bs.`,
      discountAmount: trip.discountAmount,
      prizeApplied: prize?.claim?.title || null,
      prizePriority: prize?.priority || false,
      vehicleType: normalizedVehicle,
      destinationZone: destinationZone.zone?.name || null,
      scheduledFor: scheduledFor ? scheduledFor.toISOString() : null,
      scheduledLabel: scheduledFor ? formatBoliviaDateTime(scheduledFor) : null,
      tipAmount,
      stops,
      // El PIN de abordaje y el enlace para compartir solo se devuelven al
      // pasajero autenticado que creó la carrera.
      boardingPin,
      shareUrl: `${getAppUrl()}/compartir/${sharedToken}`,
      urlSeguimiento: `${getAppUrl()}/seguimiento/${trip.id}`,
      urlPago: `${getAppUrl()}/pagar/${trip.id}`,
    });
  } catch (error: any) {
    console.error("Error al crear carrera de mototaxi:", error);
    return NextResponse.json(
      { error: "Error interno al solicitar mototaxi" },
      { status: 500 }
    );
  }
}
