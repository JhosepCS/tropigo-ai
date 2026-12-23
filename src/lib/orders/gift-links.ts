import { prisma } from "@/lib/prisma";
import { formatBoliviaDateTime } from "@/lib/scheduling/bolivia";

export type GiftActionResult =
  | { ok: true; view: GiftRecipientView; alreadyResponded?: boolean }
  | { ok: false; error: string; status: number };

export interface GiftRecipientView {
  recipientName: string | null;
  senderName: string;
  merchantName: string;
  giftMessage: string | null;
  code: string;
  status: string;
  statusLabel: string;
  scheduledFor: string | null;
  scheduledLabel: string | null;
  confirmedAt: string | null;
  declinedAt: string | null;
  declineReason: string | null;
  items: Array<{ name: string; quantity: number }>;
}

const GIFT_STATUS_LABELS: Record<string, string> = {
  PROGRAMADO: "Programado",
  RECIBIDO: "Recibido por el comercio",
  EN_PREPARACION: "En preparación",
  LISTO_RECOJO: "Listo para despacho",
  ASIGNADO: "En camino",
  EN_CAMINO: "En camino",
  ENTREGADO: "Entregado",
  CANCELADO: "Cancelado",
};

function cleanName(name: string | null | undefined, fallback: string): string {
  const value = String(name || "").replace(/^\[DEMO\]\s*/i, "").trim();
  return value || fallback;
}

function toView(order: {
  recipientName: string | null;
  giftMessage: string | null;
  orderNumber: string;
  status: string;
  scheduledFor: Date | null;
  recipientConfirmedAt: Date | null;
  recipientDeclinedAt: Date | null;
  recipientDeclineReason: string | null;
  customer: { name: string | null } | null;
  merchant: { name: string } | null;
  items: Array<{ productName: string; quantity: number }>;
}): GiftRecipientView {
  return {
    recipientName: order.recipientName,
    senderName: cleanName(order.customer?.name, "Alguien que te quiere"),
    merchantName: cleanName(order.merchant?.name, "TropiGO"),
    giftMessage: order.giftMessage,
    code: order.orderNumber,
    status: order.status,
    statusLabel: GIFT_STATUS_LABELS[order.status] || order.status,
    scheduledFor: order.scheduledFor?.toISOString() || null,
    scheduledLabel: order.scheduledFor
      ? formatBoliviaDateTime(order.scheduledFor)
      : null,
    confirmedAt: order.recipientConfirmedAt?.toISOString() || null,
    declinedAt: order.recipientDeclinedAt?.toISOString() || null,
    declineReason: order.recipientDeclineReason,
    items: order.items.map((item) => ({
      name: item.productName,
      quantity: item.quantity,
    })),
  };
}

const GIFT_SELECT = {
  id: true,
  orderNumber: true,
  status: true,
  isGift: true,
  recipientName: true,
  giftMessage: true,
  scheduledFor: true,
  recipientConfirmedAt: true,
  recipientDeclinedAt: true,
  recipientDeclineReason: true,
  customer: { select: { name: true } },
  merchant: { select: { name: true } },
  items: { select: { productName: true, quantity: true } },
} as const;

function validToken(token: string): string | null {
  const clean = String(token || "").trim();
  if (clean.length < 16 || clean.length > 100) return null;
  return clean;
}

export async function getGiftView(
  token: string
): Promise<GiftRecipientView | null> {
  const clean = validToken(token);
  if (!clean) return null;
  const order = await prisma.order.findUnique({
    where: { recipientToken: clean },
    select: GIFT_SELECT,
  });
  if (!order || !order.isGift) return null;
  return toView(order);
}

export async function respondToGift(input: {
  token: string;
  action: unknown;
  reason?: unknown;
}): Promise<GiftActionResult> {
  const clean = validToken(input.token);
  if (!clean) {
    return { ok: false, error: "Enlace de regalo no válido.", status: 404 };
  }

  const action = String(input.action || "").toLowerCase();
  if (action !== "confirm" && action !== "decline") {
    return { ok: false, error: "Acción no válida.", status: 400 };
  }

  const reason =
    typeof input.reason === "string" ? input.reason.trim().slice(0, 200) : "";

  const order = await prisma.order.findUnique({
    where: { recipientToken: clean },
    select: GIFT_SELECT,
  });
  if (!order || !order.isGift) {
    return { ok: false, error: "Enlace de regalo no encontrado.", status: 404 };
  }

  if (order.status === "CANCELADO") {
    return {
      ok: false,
      error: "Este pedido fue cancelado. Escribe a TropiGO si tienes dudas.",
      status: 409,
    };
  }

  if (action === "confirm") {
    if (order.recipientDeclinedAt) {
      return {
        ok: false,
        error: "Ya habías rechazado este regalo. Contacta a quien te lo envió.",
        status: 409,
      };
    }
    if (order.recipientConfirmedAt) {
      return {
        ok: true,
        alreadyResponded: true,
        view: toView(order),
      };
    }
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { recipientConfirmedAt: new Date() },
      select: GIFT_SELECT,
    });
    await Promise.all([
      prisma.orderStatusHistory
        .create({
          data: {
            orderId: order.id,
            fromStatus: order.status,
            toStatus: order.status,
            comment:
              "La persona que recibe el regalo confirmó que lo espera y acepta recibirlo.",
          },
        })
        .catch(() => {}),
      prisma.activityLog
        .create({
          data: {
            action: "GIFT_RECIPIENT_CONFIRMED",
            entityName: "Order",
            entityId: order.id,
            provider: "gift_link",
            channel: "web",
            status: "success",
            detailsJson: JSON.stringify({ orderNumber: order.orderNumber }),
          },
        })
        .catch(() => {}),
    ]);
    return { ok: true, view: toView(updated) };
  }

  // decline
  if (order.recipientConfirmedAt) {
    return {
      ok: false,
      error: "Ya habías confirmado este regalo. Si hay un problema, escribe a TropiGO.",
      status: 409,
    };
  }
  if (order.recipientDeclinedAt) {
    return { ok: true, alreadyResponded: true, view: toView(order) };
  }
  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      recipientDeclinedAt: new Date(),
      recipientDeclineReason: reason || "Sin motivo indicado",
    },
    select: GIFT_SELECT,
  });
  await Promise.all([
    prisma.orderStatusHistory
      .create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: order.status,
          comment: `La persona que recibe el regalo lo rechazó: ${
            reason || "sin motivo indicado"
          }. El pedido no se cancela automáticamente; el equipo de TropiGO revisará el caso.`,
        },
      })
      .catch(() => {}),
    prisma.activityLog
      .create({
        data: {
          action: "GIFT_RECIPIENT_DECLINED",
          entityName: "Order",
          entityId: order.id,
          provider: "gift_link",
          channel: "web",
          status: "success",
          detailsJson: JSON.stringify({
            orderNumber: order.orderNumber,
            reason: reason || null,
          }),
        },
      })
      .catch(() => {}),
  ]);
  return { ok: true, view: toView(updated) };
}
