/**
 * Tipo de vehículo del repartidor/conductor, normalizado para la interfaz.
 * El panel del trabajador y el mapa usan el mismo criterio para mostrar la
 * moto, el torito o la bicicleta correcta.
 */
export type RiderVehicleKind = "MOTO" | "TORITO" | "BICICLETA";

export function riderVehicleKind(value?: string | null): RiderVehicleKind {
  const normalized = String(value || "").toUpperCase();
  if (normalized.includes("TORITO") || normalized.includes("TRIMOVIL")) {
    return "TORITO";
  }
  if (normalized.includes("BICI")) return "BICICLETA";
  return "MOTO";
}

/**
 * Una oferta de mototaxi solo se muestra a un conductor con el vehículo que
 * el pasajero pidió. La bicicleta no puede tomar carreras de pasajeros.
 */
export function rideMatchesRiderVehicle(
  riderVehicleType?: string | null,
  rideVehicleType?: string | null
): boolean {
  const rider = riderVehicleKind(riderVehicleType);
  if (rider === "BICICLETA") return false;
  return rider === riderVehicleKind(rideVehicleType);
}
