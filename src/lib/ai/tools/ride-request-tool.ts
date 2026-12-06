import { prisma } from "../../prisma";
import { IAssistantTool } from "./types";
import { findActiveZoneForQuery, OrderToolContext } from "../../orders/order-service";
import {
  calculateRideFare,
  getRideFareConfig,
  normalizeVehicleType,
} from "../../rides/fare";
import { consumeRidePrizeClaim } from "../../loyalty/service";
import { getAppUrl } from "../../app-url";

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

const ACTIVE_RIDE_STATUSES = ["SOLICITADO", "CONDUCTOR_ASIGNADO", "EN_CURSO"];

/**
 * Crea una carrera de mototaxi/torito real para el cliente de la conversación.
 *
 * La tarifa SIEMPRE se calcula en el servidor con el tarifario oficial y la
 * zona de destino. Nunca se acepta un precio enviado por el modelo. Si el
 * cliente ya tiene una carrera activa, se devuelve esa misma carrera para no
 * duplicar solicitudes.
 */
export const rideRequestTool: IAssistantTool = {
  name: "solicitar_mototaxi",
  description:
    "Solicita una carrera real de mototaxi o torito para el cliente de esta conversación. " +
    "Úsala SOLO después de confirmar con el cliente el punto de partida, el destino y el vehículo (MOTO o TORITO). " +
    "Calcula la tarifa oficial en el servidor, aplica premios de fidelidad pendientes y devuelve el código VIAJE-XXXX. " +
    "Si falta el origen o el destino, no la llames: pregunta primero.",
  parameters: {
    type: "object",
    properties: {
      origen: {
        type: "string",
        description:
          "Punto de partida confirmado por el cliente (barrio, negocio, calle o referencia en Ivirgarzama).",
      },
      destino: {
        type: "string",
        description:
          "Punto de destino confirmado por el cliente (barrio, negocio, calle o referencia en Ivirgarzama).",
      },
      vehiculo: {
        type: "string",
        enum: ["MOTO", "TORITO"],
        description:
          "MOTO para 1 pasajero; TORITO para hasta 3 pasajeros, compras o equipaje.",
      },
      pasajeroNombre: {
        type: "string",
        description: "Nombre del pasajero, si el cliente lo indicó.",
      },
      metodoPago: {
        type: "string",
        enum: ["EFECTIVO", "QR_SIMPLE"],
        description: "Forma de pago de la carrera. Por defecto EFECTIVO.",
      },
      notas: {
        type: "string",
        description: "Referencia adicional para el conductor (portón, color de casa, etc.).",
      },
    },
    required: ["origen", "destino"],
  },
  async execute(
    args: {
      origen?: string;
      destino?: string;
      vehiculo?: string;
      pasajeroNombre?: string;
      metodoPago?: string;
      notas?: string;
    },
    context?: OrderToolContext
  ) {
    try {
      const origen = String(args?.origen || "").trim();
      const destino = String(args?.destino || "").trim();

      if (!origen || !destino) {
        return {
          error:
            "Falta el punto de partida o el destino. Pregunta al cliente ambos datos antes de solicitar la carrera.",
        };
      }

      if (!context?.customerId) {
        return {
          error:
            "No se pudo identificar al cliente de esta conversación. Pide que escriba desde su WhatsApp registrado o deriva a un operador.",
        };
      }

      const customer = await prisma.customer.findUnique({
        where: { id: context.customerId },
        select: { id: true, name: true, phone: true },
      });

      if (!customer) {
        return {
          error:
            "No se encontró el cliente en el sistema. Deriva a un operador para registrar la carrera manualmente.",
        };
      }

      // Evita carreras duplicadas si el modelo repite la solicitud.
      const activeRide = await prisma.rideTrip.findFirst({
        where: {
          customerId: customer.id,
          status: { in: ACTIVE_RIDE_STATUSES },
        },
        orderBy: { createdAt: "desc" },
        include: { assignedRider: true },
      });

      if (activeRide) {
        const riderName =
          activeRide.assignedRider?.name?.replace(/^\[DEMO\]\s*/i, "") ||
          "buscando conductor cercano";
        return {
          yaExistente: true,
          tripNumber: activeRide.tripNumber,
          tripId: activeRide.id,
          estado: activeRide.status,
          tarifaBs: activeRide.fareAmount,
          conductor: riderName,
          mensaje: `🛵 Ya tienes la carrera *${activeRide.tripNumber}* en curso (${activeRide.status}). Conductor: ${riderName}. Tarifa: ${activeRide.fareAmount.toFixed(
            2
          )} Bs. No se creó otra carrera.`,
        };
      }

      const normalizedVehicle = normalizeVehicleType(args?.vehiculo);
      const fareConfig = await getRideFareConfig();
      const [destinationZone, originZone] = await Promise.all([
        findActiveZoneForQuery(destino),
        findActiveZoneForQuery(origen),
      ]);

      if (!destinationZone.zone && !originZone.zone) {
        return {
          requiereZona: true,
          error:
            "No se reconoció ninguna zona oficial de Ivirgarzama para el origen ni el destino. Pide una referencia más exacta (barrio o lugar conocido) y no inventes la tarifa.",
          zonasDisponibles: destinationZone.zones.slice(0, 8).map((z) => z.name),
        };
      }

      const fareBreakdown = calculateRideFare({
        zoneFare:
          destinationZone.zone?.baseRideCost || originZone.zone?.baseRideCost,
        vehicleType: normalizedVehicle,
        config: fareConfig,
      });

      const count = await prisma.rideTrip.count();
      const tripNumber = `VIAJE-${2000 + count + 1}`;

      const { trip, prize } = await prisma.$transaction(async (tx) => {
        const created = await tx.rideTrip.create({
          data: {
            tripNumber,
            customerId: customer.id,
            cityId:
              destinationZone.zone?.cityId || originZone.zone?.cityId || null,
            originZoneId: originZone.zone?.id || null,
            destZoneId: destinationZone.zone?.id || null,
            vehicleType: normalizedVehicle,
            originAddress: origen,
            destinationAddress: destino,
            fareAmount: fareBreakdown.fare,
            status: "SOLICITADO",
            paymentMethod:
              args?.metodoPago === "QR_SIMPLE" ? "QR_SIMPLE" : "EFECTIVO",
            paymentStatus: "PENDIENTE",
            passengerNotes: args?.notas?.trim() || null,
          },
        });

        const consumption = await consumeRidePrizeClaim(tx, {
          customerId: customer.id,
          rideId: created.id,
          tripNumber,
          fareAmount: fareBreakdown.fare,
        });

        if (!consumption.consumed) {
          return { trip: created, prize: null as any };
        }

        const finalFare = round2(
          Math.max(0, fareBreakdown.fare - consumption.discountAmount)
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

      await prisma.activityLog
        .create({
          data: {
            action: `Nueva carrera mototaxi solicitada por IA: ${tripNumber}`,
            provider: "mototaxi_dispatch",
            channel: context?.source === "WHATSAPP" ? "whatsapp" : "webchat",
            status: "success",
            detailsJson: JSON.stringify({
              tripNumber,
              pasajero: customer.name,
              origen,
              destino,
              vehiculo: normalizedVehicle,
              tarifaBase: fareBreakdown.fare,
              tarifaFinal: trip.fareAmount,
              descuentoPremio: trip.discountAmount,
              premioFidelidad: prize?.claim?.title || null,
              zonaDestino: destinationZone.zone?.name || null,
            }),
          },
        })
        .catch(() => {});

      return {
        success: true,
        tripNumber: trip.tripNumber,
        tripId: trip.id,
        estado: "SOLICITADO",
        vehiculo: normalizedVehicle === "TORITO" ? "Torito Trimóvil" : "Mototaxi",
        tarifaBs: trip.fareAmount,
        tarifaFormateada: `${trip.fareAmount.toFixed(2)} Bs.`,
        descuentoPremioBs: trip.discountAmount,
        premioAplicado: prize?.claim?.title || null,
        zonaDestino: destinationZone.zone?.name || null,
        urlSeguimiento: `${getAppUrl()}/seguimiento/${trip.id}`,
        urlPago: `${getAppUrl()}/pagar/${trip.id}`,
        mensaje:
          `🛵 ¡Carrera *${trip.tripNumber}* solicitada! ${normalizedVehicle === "TORITO" ? "Torito" : "Moto"} de ${origen} a ${destino}. ` +
          `Tarifa: *${trip.fareAmount.toFixed(2)} Bs.*` +
          (trip.discountAmount > 0
            ? ` (premio aplicado: -${trip.discountAmount.toFixed(2)} Bs.)`
            : "") +
          `. Estamos avisando a los conductores más cercanos.`,
        instruccionParaIA:
          "Confirma el código VIAJE-XXXX y la tarifa en 2 líneas. El cliente puede escribir el código para ver el estado o el conductor asignado.",
      };
    } catch (err: any) {
      console.error("[Tool: solicitar_mototaxi] Error:", err);
      return {
        error: `No se pudo registrar la carrera: ${err.message}. Deriva a un operador si el problema continúa.`,
      };
    }
  },
};
