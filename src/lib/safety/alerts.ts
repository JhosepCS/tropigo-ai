import { prisma } from "@/lib/prisma";

export const SAFETY_ALERT_CATEGORIES = ["SOS", "INCIDENTE"] as const;
export type SafetyAlertCategory = (typeof SAFETY_ALERT_CATEGORIES)[number];

export const SAFETY_ALERT_STATUSES = [
  "ABIERTA",
  "EN_ATENCION",
  "RESUELTA",
] as const;
export type SafetyAlertStatus = (typeof SAFETY_ALERT_STATUSES)[number];

/** Pedidos que aún no terminan (los programados todavía no están en curso). */
export const ACTIVE_ORDER_STATUSES = [
  "PROGRAMADO",
  "RECIBIDO",
  "EN_PREPARACION",
  "LISTO_RECOJO",
  "ASIGNADO",
  "EN_CAMINO",
] as const;

/** Estados de un pedido en los que el cliente puede pedir auxilio. */
export const ALERTABLE_ORDER_STATUSES = [
  "RECIBIDO",
  "EN_PREPARACION",
  "LISTO_RECOJO",
  "ASIGNADO",
  "EN_CAMINO",
] as const;

export const ACTIVE_RIDE_STATUSES = [
  "SOLICITADO",
  "CONDUCTOR_ASIGNADO",
  "EN_CURSO",
] as const;

export const ALERTABLE_RIDE_STATUSES = [
  "SOLICITADO",
  "CONDUCTOR_ASIGNADO",
  "EN_CURSO",
] as const;

export type CreateAlertResult =
  | {
      ok: true;
      duplicate: boolean;
      alert: {
        id: string;
        category: string;
        status: string;
        createdAt: string;
      };
    }
  | { ok: false; error: string; status: number };

export async function createSafetyAlert(input: {
  customerId: string;
  orderId?: string | null;
  rideTripId?: string | null;
  category: unknown;
  message?: unknown;
  latitude?: unknown;
  longitude?: unknown;
}): Promise<CreateAlertResult> {
  const category = String(input.category || "SOS").toUpperCase();
  if (!SAFETY_ALERT_CATEGORIES.includes(category as SafetyAlertCategory)) {
    return { ok: false, error: "Tipo de alerta no válido.", status: 400 };
  }

  const message =
    typeof input.message === "string" ? input.message.trim().slice(0, 300) : "";
  if (category === "INCIDENTE" && message.length < 3) {
    return {
      ok: false,
      error: "Describe brevemente lo que está pasando.",
      status: 400,
    };
  }

  const lat =
    typeof input.latitude === "number" && Number.isFinite(input.latitude)
      ? Math.max(-90, Math.min(90, input.latitude))
      : null;
  const lng =
    typeof input.longitude === "number" && Number.isFinite(input.longitude)
      ? Math.max(-180, Math.min(180, input.longitude))
      : null;

  const orderId = String(input.orderId || "").trim() || null;
  const rideTripId = String(input.rideTripId || "").trim() || null;
  if (!orderId && !rideTripId) {
    return {
      ok: false,
      error: "Indica el pedido o viaje activo al que corresponde la alerta.",
      status: 400,
    };
  }

  let entityName = "RideTrip";
  let entityId = rideTripId as string;

  if (rideTripId) {
    const ride = await prisma.rideTrip.findFirst({
      where: { id: rideTripId, customerId: input.customerId },
      select: { id: true, status: true },
    });
    if (!ride) {
      return { ok: false, error: "Viaje no encontrado.", status: 404 };
    }
    if (
      !ALERTABLE_RIDE_STATUSES.includes(
        ride.status as (typeof ALERTABLE_RIDE_STATUSES)[number]
      )
    ) {
      return {
        ok: false,
        error: "Solo puedes enviar una alerta de un viaje activo.",
        status: 409,
      };
    }
  } else if (orderId) {
    const order = await prisma.order.findFirst({
      where: { id: orderId, customerId: input.customerId },
      select: { id: true, status: true },
    });
    if (!order) {
      return { ok: false, error: "Pedido no encontrado.", status: 404 };
    }
    if (
      !ALERTABLE_ORDER_STATUSES.includes(
        order.status as (typeof ALERTABLE_ORDER_STATUSES)[number]
      )
    ) {
      return {
        ok: false,
        error: "Solo puedes enviar una alerta de un pedido activo.",
        status: 409,
      };
    }
    entityName = "Order";
    entityId = orderId;
  }

  // Evita alertas duplicadas si el botón se toca dos veces en segundos.
  const recent = await prisma.safetyAlert.findFirst({
    where: {
      customerId: input.customerId,
      orderId: rideTripId ? null : orderId,
      rideTripId: rideTripId || null,
      status: { in: ["ABIERTA", "EN_ATENCION"] },
      createdAt: { gte: new Date(Date.now() - 3 * 60 * 1000) },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, category: true, status: true, createdAt: true },
  });
  if (recent) {
    return {
      ok: true,
      duplicate: true,
      alert: {
        id: recent.id,
        category: recent.category,
        status: recent.status,
        createdAt: recent.createdAt.toISOString(),
      },
    };
  }

  const created = await prisma.safetyAlert.create({
    data: {
      customerId: input.customerId,
      orderId: rideTripId ? null : orderId,
      rideTripId: rideTripId || null,
      category,
      message: message || null,
      latitude: lat,
      longitude: lng,
    },
    select: { id: true, category: true, status: true, createdAt: true },
  });

  await prisma.activityLog
    .create({
      data: {
        action: category === "SOS" ? "SAFETY_SOS_TRIGGERED" : "SAFETY_INCIDENT_REPORTED",
        entityName,
        entityId,
        provider: "customer_app",
        channel: "app",
        status: "success",
        detailsJson: JSON.stringify({
          alertId: created.id,
          customerId: input.customerId,
          hasLocation: lat != null && lng != null,
        }),
      },
    })
    .catch(() => {});

  return {
    ok: true,
    duplicate: false,
    alert: {
      id: created.id,
      category: created.category,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
    },
  };
}

export async function updateSafetyAlertStatus(input: {
  alertId: string;
  status: unknown;
  userId: string;
  note?: unknown;
}): Promise<
  | {
      ok: true;
      alert: { id: string; status: string; updatedAt: string };
    }
  | { ok: false; error: string; status: number }
> {
  const status = String(input.status || "").toUpperCase();
  if (!SAFETY_ALERT_STATUSES.includes(status as SafetyAlertStatus)) {
    return { ok: false, error: "Estado de alerta no válido.", status: 400 };
  }
  const note =
    typeof input.note === "string" ? input.note.trim().slice(0, 500) : "";

  const existing = await prisma.safetyAlert.findUnique({
    where: { id: input.alertId },
    select: { id: true, status: true, attendedByUserId: true },
  });
  if (!existing) {
    return { ok: false, error: "Alerta no encontrada.", status: 404 };
  }

  const now = new Date();
  const updated = await prisma.safetyAlert.update({
    where: { id: existing.id },
    data: {
      status,
      ...(status === "ABIERTA"
        ? {}
        : {
            attendedByUserId: existing.attendedByUserId || input.userId,
            attendedAt: now,
          }),
      ...(status === "RESUELTA"
        ? { resolutionNote: note || "Atendida por el equipo de TropiGO." }
        : {}),
    },
    select: { id: true, status: true, updatedAt: true },
  });

  await prisma.activityLog
    .create({
      data: {
        userId: input.userId,
        action: "SAFETY_ALERT_UPDATED",
        entityName: "SafetyAlert",
        entityId: existing.id,
        provider: "crm",
        channel: "system",
        status: "success",
        detailsJson: JSON.stringify({
          from: existing.status,
          to: status,
          note: note || null,
        }),
      },
    })
    .catch(() => {});

  return {
    ok: true,
    alert: {
      id: updated.id,
      status: updated.status,
      updatedAt: updated.updatedAt.toISOString(),
    },
  };
}

type RiderSummary = {
  name: string;
  phone: string | null;
  plateNumber: string;
  vehicleType: string;
} | null;

function serializeRider(rider: RiderSummary) {
  return rider
    ? {
        name: rider.name,
        phone: rider.phone,
        plateNumber: rider.plateNumber,
        vehicleType: rider.vehicleType,
      }
    : null;
}

/** Contexto de seguridad del cliente autenticado (servicios activos y contactos). */
export async function getCustomerSafetyContext(customerId: string) {
  const [orders, rides, contacts, alerts] = await Promise.all([
    prisma.order.findMany({
      where: {
        customerId,
        status: { in: [...ACTIVE_ORDER_STATUSES] },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        scheduledFor: true,
        isGift: true,
        deliveryAddressText: true,
        assignedRider: {
          select: {
            name: true,
            phone: true,
            plateNumber: true,
            vehicleType: true,
          },
        },
      },
    }),
    prisma.rideTrip.findMany({
      where: {
        customerId,
        status: { in: [...ACTIVE_RIDE_STATUSES] },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        tripNumber: true,
        status: true,
        scheduledFor: true,
        originAddress: true,
        destinationAddress: true,
        assignedRider: {
          select: {
            name: true,
            phone: true,
            plateNumber: true,
            vehicleType: true,
          },
        },
      },
    }),
    prisma.trustedContact.findMany({
      where: { customerId },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, phone: true },
    }),
    prisma.safetyAlert.findMany({
      where: { customerId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        category: true,
        status: true,
        message: true,
        createdAt: true,
        order: { select: { orderNumber: true } },
        rideTrip: { select: { tripNumber: true } },
      },
    }),
  ]);

  return {
    orders: orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      scheduledFor: order.scheduledFor?.toISOString() || null,
      isGift: order.isGift,
      title: order.deliveryAddressText,
      canAlert: (ALERTABLE_ORDER_STATUSES as readonly string[]).includes(
        order.status
      ),
      rider: serializeRider(order.assignedRider),
    })),
    rides: rides.map((ride) => ({
      id: ride.id,
      tripNumber: ride.tripNumber,
      status: ride.status,
      scheduledFor: ride.scheduledFor?.toISOString() || null,
      title: `${ride.originAddress} → ${ride.destinationAddress}`,
      canAlert: (ALERTABLE_RIDE_STATUSES as readonly string[]).includes(
        ride.status
      ),
      rider: serializeRider(ride.assignedRider),
    })),
    contacts: contacts.map((contact) => ({
      id: contact.id,
      name: contact.name,
      phone: contact.phone,
    })),
    alerts: alerts.map((alert) => ({
      id: alert.id,
      category: alert.category,
      status: alert.status,
      message: alert.message,
      createdAt: alert.createdAt.toISOString(),
      serviceCode: alert.order?.orderNumber || alert.rideTrip?.tripNumber || null,
    })),
  };
}
