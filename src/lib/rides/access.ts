import type { Prisma } from "@prisma/client";

/**
 * Datos mínimos de una carrera para el panel de acceso del trabajador.
 * Se usa tanto en la carga inicial del servidor como en el refresco de 10 s.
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
  customer: { select: { name: true, phone: true } },
} satisfies Prisma.RideTripSelect;

export type AccessRideSource = Prisma.RideTripGetPayload<{
  select: typeof accessRideSelect;
}>;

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
  };
}

export type AccessRide = ReturnType<typeof serializeAccessRide>;
