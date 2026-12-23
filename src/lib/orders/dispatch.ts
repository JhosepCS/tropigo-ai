import { prisma } from "../prisma";
import {
  ORDER_ACTIVATION_LEAD_MINUTES,
  formatBoliviaDateTime,
} from "../scheduling/bolivia";
import {
  notifyMerchantNewOrder,
  sendOrderStatusNotification,
} from "../whatsapp/notifications";

/**
 * Despacho automático de pedidos de delivery.
 *
 * Regla de oro: el pedido NO se asigna hasta que un repartidor acepta una
 * oferta. Mientras tanto sigue en LISTO_RECOJO y sin `assignedRiderId`, así
 * que dos repartidores nunca pueden tomar la misma carrera.
 *
 * El flujo es:
 *   1. El pedido pasa a LISTO_RECOJO.
 *   2. Se crea una oferta PENDING con vencimiento (90 s) al repartidor libre
 *      con menos entregas.
 *   3. Si vence, `runDispatchTick` la marca EXPIRED y ofrece al siguiente.
 *   4. Si se agotan los intentos, el pedido entra a la cola de excepciones.
 */

export const OFFER_TTL_SECONDS = 90;
export const MAX_OFFERS_PER_ORDER = 3;
export const MERCHANT_CONFIRM_TIMEOUT_MINUTES = 10;
export const NO_RIDER_ESCALATION_MINUTES = 5;

export interface DispatchTickResult {
  expiredOffers: number;
  offered: number;
  noRiders: number;
  escalated: number;
  merchantEscalated: number;
  scheduledActivated: number;
}

export interface OfferResult {
  offered: boolean;
  riderId?: string;
  reason?:
    | "not_ready"
    | "already_assigned"
    | "offer_pending"
    | "no_riders"
    | "race"
    | "max_offers";
}

/**
 * Ofrece el pedido al siguiente repartidor disponible.
 * Es idempotente: si ya hay una oferta vigente, no crea otra.
 */
export async function offerOrderToNextRider(
  orderId: string,
  now: Date = new Date()
): Promise<OfferResult> {
  return prisma.$transaction(
    async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          assignedRiderId: true,
          dispatchVersion: true,
          dispatchEscalatedAt: true,
          updatedAt: true,
          _count: { select: { offers: true } },
        },
      });

      if (!order) return { offered: false, reason: "not_ready" };
      if (order.assignedRiderId) {
        return { offered: false, reason: "already_assigned" };
      }
      if (order.status !== "LISTO_RECOJO" || order.dispatchEscalatedAt) {
        return { offered: false, reason: "not_ready" };
      }
      if (order._count.offers >= MAX_OFFERS_PER_ORDER) {
        return { offered: false, reason: "max_offers" };
      }

      const pendingOffer = await tx.orderOffer.count({
        where: { orderId, status: "PENDING", expiresAt: { gt: now } },
      });
      if (pendingOffer > 0) return { offered: false, reason: "offer_pending" };

      const previousOffers = await tx.orderOffer.findMany({
        where: { orderId },
        select: { riderId: true },
      });
      const alreadyOffered = previousOffers.map((offer) => offer.riderId);

      const rider = await tx.rider.findFirst({
        where: {
          isActive: true,
          isAvailable: true,
          status: "ACTIVO",
          ...(alreadyOffered.length > 0
            ? { id: { notIn: alreadyOffered } }
            : {}),
          // Un repartidor no puede tener dos ofertas vigentes a la vez.
          offers: {
            none: { status: "PENDING", expiresAt: { gt: now } },
          },
        },
        orderBy: [{ totalDeliveries: "asc" }, { createdAt: "asc" }],
        select: { id: true, name: true },
      });

      if (!rider) return { offered: false, reason: "no_riders" };

      // CAS: solo el tick que gana la versión puede crear la oferta.
      const locked = await tx.order.updateMany({
        where: {
          id: orderId,
          status: "LISTO_RECOJO",
          assignedRiderId: null,
          dispatchVersion: order.dispatchVersion,
          dispatchEscalatedAt: null,
        },
        data: { dispatchVersion: { increment: 1 } },
      });
      if (locked.count !== 1) return { offered: false, reason: "race" };

      const expiresAt = new Date(now.getTime() + OFFER_TTL_SECONDS * 1000);
      await tx.orderOffer.create({
        data: { orderId, riderId: rider.id, expiresAt },
      });

      await tx.activityLog.create({
        data: {
          action: "ORDER_OFFERED",
          entityName: "Order",
          entityId: orderId,
          provider: "dispatch",
          channel: "system",
          status: "success",
          detailsJson: JSON.stringify({
            orderNumber: order.orderNumber,
            riderId: rider.id,
            riderName: rider.name,
            expiresAt: expiresAt.toISOString(),
          }),
        },
      });

      return { offered: true, riderId: rider.id };
    },
    { timeout: 20000, maxWait: 10000 }
  );
}

/**
 * Tick de despacho. Se ejecuta cada minuto (Supabase pg_cron) y también puede
 * invocarse a mano desde /api/cron/tick.
 *
 * Es idempotente: correrlo dos veces seguidas no duplica ofertas ni avisos.
 */
export async function runDispatchTick(
  now: Date = new Date()
): Promise<DispatchTickResult> {
  const result: DispatchTickResult = {
    expiredOffers: 0,
    offered: 0,
    noRiders: 0,
    escalated: 0,
    merchantEscalated: 0,
    scheduledActivated: 0,
  };

  // 0. Activar pedidos PROGRAMADO cuando llega su hora (con margen de cocina).
  //    Pasan a RECIBIDO y desde ese momento entran al flujo normal de despacho.
  const activationCutoff = new Date(
    now.getTime() + ORDER_ACTIVATION_LEAD_MINUTES * 60_000
  );
  const dueScheduled = await prisma.order.findMany({
    where: {
      status: "PROGRAMADO",
      scheduledFor: { not: null, lte: activationCutoff },
    },
    orderBy: { scheduledFor: "asc" },
    take: 25,
    select: { id: true, orderNumber: true, scheduledFor: true },
  });

  for (const scheduled of dueScheduled) {
    const activated = await prisma.$transaction(async (tx) => {
      const claimed = await tx.order.updateMany({
        where: {
          id: scheduled.id,
          status: "PROGRAMADO",
          scheduledFor: { not: null, lte: activationCutoff },
        },
        data: { status: "RECIBIDO" },
      });
      if (claimed.count !== 1) return false;

      await tx.orderStatusHistory.create({
        data: {
          orderId: scheduled.id,
          fromStatus: "PROGRAMADO",
          toStatus: "RECIBIDO",
          comment: `Pedido programado activado para ${
            scheduled.scheduledFor
              ? formatBoliviaDateTime(scheduled.scheduledFor)
              : "su horario"
          }`,
        },
      });
      await tx.activityLog.create({
        data: {
          action: "SCHEDULED_ORDER_ACTIVATED",
          entityName: "Order",
          entityId: scheduled.id,
          provider: "dispatch",
          channel: "system",
          status: "success",
          detailsJson: JSON.stringify({
            orderNumber: scheduled.orderNumber,
            scheduledFor: scheduled.scheduledFor?.toISOString() || null,
          }),
        },
      });
      return true;
    });

    if (!activated) continue;
    result.scheduledActivated += 1;
    sendOrderStatusNotification(scheduled.id, "RECIBIDO").catch(() => {});
    notifyMerchantNewOrder(scheduled.id).catch(() => {});
  }

  // 1. Vencer ofertas que ya expiraron.
  const expiring = await prisma.orderOffer.findMany({
    where: { status: "PENDING", expiresAt: { lte: now } },
    select: { id: true, orderId: true },
    take: 200,
  });

  for (const offer of expiring) {
    const updated = await prisma.orderOffer.updateMany({
      where: { id: offer.id, status: "PENDING", expiresAt: { lte: now } },
      data: { status: "EXPIRED", respondedAt: now },
    });
    if (updated.count === 1) result.expiredOffers += 1;
  }

  // 2. Ofrecer los pedidos listos que no tienen oferta vigente.
  const readyOrders = await prisma.order.findMany({
    where: {
      status: "LISTO_RECOJO",
      assignedRiderId: null,
      dispatchEscalatedAt: null,
      offers: { none: { status: "PENDING", expiresAt: { gt: now } } },
    },
    orderBy: { updatedAt: "asc" },
    take: 25,
    select: {
      id: true,
      orderNumber: true,
      updatedAt: true,
      _count: { select: { offers: true } },
    },
  });

  for (const order of readyOrders) {
    if (order._count.offers >= MAX_OFFERS_PER_ORDER) {
      const escalated = await prisma.order.updateMany({
        where: {
          id: order.id,
          status: "LISTO_RECOJO",
          assignedRiderId: null,
          dispatchEscalatedAt: null,
        },
        data: {
          dispatchEscalatedAt: now,
          dispatchException: "SIN_ACEPTACION",
        },
      });
      if (escalated.count === 1) result.escalated += 1;
      continue;
    }

    const offer = await offerOrderToNextRider(order.id, now);
    if (offer.offered) {
      result.offered += 1;
      continue;
    }

    if (offer.reason === "no_riders") {
      result.noRiders += 1;
      const staleMinutes =
        (now.getTime() - order.updatedAt.getTime()) / 60000;
      if (staleMinutes >= NO_RIDER_ESCALATION_MINUTES) {
        const escalated = await prisma.order.updateMany({
          where: {
            id: order.id,
            status: "LISTO_RECOJO",
            assignedRiderId: null,
            dispatchEscalatedAt: null,
          },
          data: {
            dispatchEscalatedAt: now,
            dispatchException: "SIN_RIDER",
          },
        });
        if (escalated.count === 1) result.escalated += 1;
      }
    }
  }

  // 3. Comercios que no confirman el pedido a tiempo.
  const merchantCutoff = new Date(
    now.getTime() - MERCHANT_CONFIRM_TIMEOUT_MINUTES * 60000
  );
  const staleMerchantOrders = await prisma.order.findMany({
    where: {
      status: "RECIBIDO",
      dispatchEscalatedAt: null,
      OR: [
        { merchantNotifiedAt: { lt: merchantCutoff } },
        { merchantNotifiedAt: null, createdAt: { lt: merchantCutoff } },
      ],
    },
    take: 25,
    select: { id: true },
  });

  for (const order of staleMerchantOrders) {
    const escalated = await prisma.order.updateMany({
      where: { id: order.id, status: "RECIBIDO", dispatchEscalatedAt: null },
      data: {
        dispatchEscalatedAt: now,
        dispatchException: "COMERCIO_NO_CONFIRMA",
      },
    });
    if (escalated.count === 1) result.merchantEscalated += 1;
  }

  return result;
}

