import type { Prisma } from "@prisma/client";

/**
 * Datos mínimos de una carrera para el panel de acceso del trabajador.
 * Se usa tanto en la carga inicial del servidor como en el refresco de 10 s.
 * El PIN de abordaje nunca se expone aquí: solo el indicador de que existe.
 */
export const accessRideSelect = {
  id: true,
  tripNumber: true,
  status: true,
  assignedRiderId: true,
  vehicleType: true,
  originAddress: true,
  destinationAddress: true,
  originLat: true,
  originLng: true,
  destLat: true,
  destLng: true,
  fareAmount: true,
  paymentMethod: true,
  paymentStatus: true,
  passengerNotes: true,
  scheduledFor: true,
  boardingPin: true,
  tipAmount: true,
  stopsJson: true,
  customer: { select: { name: true, phone: true } },
} satisfies Prisma.RideTripSelect;

export type AccessRideSource = Prisma.RideTripGetPayload<{
  select: typeof accessRideSelect;
}>;

export type RideStop = { address: string; lat?: number; lng?: number };

function parseStops(stopsJson: string | null): RideStop[] {
  if (!stopsJson) return [];
  try {
    const parsed = JSON.parse(stopsJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (stop): stop is RideStop =>
          Boolean(stop) && typeof stop.address === "string" && stop.address.length > 0
      )
      .map((stop) => ({
        address: stop.address,
        ...(typeof stop.lat === "number" ? { lat: stop.lat } : {}),
        ...(typeof stop.lng === "number" ? { lng: stop.lng } : {}),
      }))
      .slice(0, 2);
  } catch {
    return [];
  }
}

export function serializeAccessRide(ride: AccessRideSource) {
  return {
    id: ride.id,
    tripNumber: ride.tripNumber,
    status: ride.status,
    assignedRiderId: ride.assignedRiderId,
    vehicleType: ride.vehicleType,
    originAddress: ride.originAddress,
    destinationAddress: ride.destinationAddress,
    originLat: ride.originLat,
    originLng: ride.originLng,
    destLat: ride.destLat,
    destLng: ride.destLng,
    fareAmount: ride.fareAmount,
    paymentMethod: ride.paymentMethod,
    paymentStatus: ride.paymentStatus,
    passengerNotes: ride.passengerNotes,
    passengerName: ride.customer?.name || "Pasajero",
    passengerPhone: ride.customer?.phone || null,
    scheduledFor: ride.scheduledFor?.toISOString() || null,
    tipAmount: ride.tipAmount,
    stops: parseStops(ride.stopsJson),
    requiresBoardingPin: Boolean(ride.boardingPin),
  };
}

export type AccessRide = ReturnType<typeof serializeAccessRide>;
