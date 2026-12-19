import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  confirmAndCreateOrder,
  createOrderQuote,
  findOrCreateCustomerByPhone,
  normalizeCustomerPhone,
} from "@/lib/orders/order-service";
import { sendOrderStatusNotification } from "@/lib/whatsapp/notifications";
import { getAppUrl } from "@/lib/app-url";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * POST /api/app/orders
 *
 * Registro directo de pedidos desde la aplicación TropiGO (APK / PWA).
 * Diseñado para que "no falle":
 *  - El precio SIEMPRE se recalcula en el servidor (nunca se confía en el
 *    navegador).
 *  - `clientRequestId` es idempotente: si la red se corta y la app reintenta,
 *    se devuelve el pedido ya creado en lugar de duplicarlo.
 *  - Si una notificación de WhatsApp falla, el pedido igual queda registrado.
 *
 * Las notificaciones por WhatsApp se usan solo para informar el estado; la
 * operación real (cocina, recojo, entrega) vive en los paneles de trabajadores.
 */

const BodySchema = z.object({
  merchantId: z.string().min(1, "Falta el comercio."),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1).max(99),
        notes: z.string().max(200).optional().nullable(),
      })
    )
    .min(1, "El carrito está vacío.")
    .max(50),
  customer: z.object({
    name: z.string().min(2, "Escribe tu nombre.").max(80),
    phone: z.string().min(7, "Escribe tu WhatsApp.").max(20),
  }),
  delivery: z.object({
    address: z.string().min(3, "Escribe tu dirección.").max(250),
    reference: z.string().max(200).optional().nullable(),
    latitude: z.number().min(-90).max(90).optional().nullable(),
    longitude: z.number().min(-180).max(180).optional().nullable(),
    zoneId: z.string().optional().nullable(),
  }),
  paymentMethod: z.string().max(40).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  clientRequestId: z.string().min(8, "Falta la clave de reintento.").max(100),
});

type OrderForResponse = {
  id: string;
  orderNumber: string;
  status: string;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  deliveryAddressText: string;
  referencePoint: string | null;
  distanceKm: number | null;
  createdAt: Date;
  merchant: { name: string } | null;
  items?: Array<{
    productName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }>;
};

function orderResponse(order: OrderForResponse, duplicate: boolean) {
  const appUrl = getAppUrl();
  return {
    success: true as const,
    duplicate,
    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      statusLabel:
        order.status === "RECIBIDO"
          ? "Recibido, enviado a cocina"
          : order.status,
      merchantName: order.merchant?.name?.replace(/^\[DEMO\]\s*/i, "") || "TropiGO",
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee,
      discountAmount: order.discountAmount,
      totalAmount: order.totalAmount,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      deliveryAddressText: order.deliveryAddressText,
      referencePoint: order.referencePoint,
      distanceKm: order.distanceKm,
      createdAt: order.createdAt.toISOString(),
      trackingUrl: `${appUrl}/seguimiento/${order.id}`,
      paymentUrl: `${appUrl}/pagar/${order.id}`,
      items: (order.items || []).map((item) => ({
        name: item.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        subtotal: item.subtotal,
      })),
    },
  };
}

async function findExistingOrder(clientRequestId: string) {
  return prisma.order.findUnique({
    where: { clientRequestId },
    include: { merchant: { select: { name: true } }, items: true },
  });
}

export async function POST(req: NextRequest) {
  let clientRequestId = "";

  try {
    const orderLimit = checkRateLimit({
      scope: "app-orders-ip",
      req,
      limit: 30,
      windowMs: 10 * 60 * 1000,
    });
    if (!orderLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Demasiados pedidos seguidos desde tu conexión. Espera unos minutos o escríbenos por WhatsApp.",
          code: "RATE_LIMITED",
        },
        {
          status: 429,
          headers: { "Retry-After": String(orderLimit.retryAfterSeconds) },
        }
      );
    }

    // Confirmar un pedido exige sesión: el catálogo se navega como invitado,
    // pero la acción de pedir no se acepta sin autenticación.
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        {
          success: false,
          error: "Inicia sesión o crea tu cuenta para confirmar tu pedido.",
          code: "UNAUTHORIZED",
        },
        { status: 401 }
      );
    }

    const raw = await req.json().catch(() => null);
    const parsed = BodySchema.safeParse(raw);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Datos del pedido incompletos.",
          code: "INVALID_BODY",
        },
        { status: 400 }
      );
    }

    const body = parsed.data;
    clientRequestId = body.clientRequestId;

    const { e164 } = normalizeCustomerPhone(body.customer.phone);
    if (!e164) {
      return NextResponse.json(
        {
          success: false,
          error: "El número de WhatsApp no es válido. Usa 8 dígitos (ej: 71234567).",
          code: "INVALID_PHONE",
        },
        { status: 400 }
      );
    }

    // 1. Idempotencia + cliente en paralelo: un reintento de la app devuelve
    //    el mismo pedido y no se duplica el cliente.
    const [existing, customer] = await Promise.all([
      findExistingOrder(clientRequestId),
      findOrCreateCustomerByPhone(e164, body.customer.name),
    ]);
    if (existing) {
      return NextResponse.json(orderResponse(existing, true));
    }

    if (!customer) {
      return NextResponse.json(
        { success: false, error: "No se pudo identificar al cliente.", code: "CUSTOMER" },
        { status: 400 }
      );
    }

    const productIds = Array.from(new Set(body.items.map((item) => item.productId)));

    // 2. Límite de pedidos, comercio, productos y zona en una sola tanda.
    const [recentOrders, merchant, products, zone] = await Promise.all([
      prisma.order.count({
        where: {
          customerId: customer.id,
          createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) },
        },
      }),
      prisma.merchant.findUnique({
        where: { id: body.merchantId },
        select: { id: true, name: true },
      }),
      prisma.product.findMany({
        where: { id: { in: productIds }, merchantId: body.merchantId },
        select: { id: true, name: true, isAvailable: true, price: true },
      }),
      body.delivery.zoneId
        ? prisma.deliveryZone.findUnique({
            where: { id: body.delivery.zoneId },
            select: { name: true },
          })
        : Promise.resolve(null),
    ]);

    if (recentOrders >= 6) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Registramos varios pedidos seguidos. Espera unos minutos o escríbenos por WhatsApp.",
          code: "RATE_LIMITED",
        },
        { status: 429 }
      );
    }

    // 3. Validar comercio y productos contra la base (precio del servidor).
    if (!merchant) {
      return NextResponse.json(
        { success: false, error: "El comercio no existe.", code: "MERCHANT_NOT_FOUND" },
        { status: 404 }
      );
    }

    const productById = new Map(products.map((product) => [product.id, product]));

    const missing = body.items.find((item) => !productById.has(item.productId));
    if (missing) {
      return NextResponse.json(
        {
          success: false,
          error: "Un producto del carrito ya no está en el catálogo. Actualiza y vuelve a intentar.",
          code: "PRODUCT_NOT_FOUND",
        },
        { status: 409 }
      );
    }

    const unavailable = body.items.find(
      (item) => productById.get(item.productId)?.isAvailable === false
    );
    if (unavailable) {
      return NextResponse.json(
        {
          success: false,
          error: `${
            productById.get(unavailable.productId)?.name || "Un producto"
          } está agotado. Quítalo del carrito para continuar.`,
          code: "PRODUCT_UNAVAILABLE",
        },
        { status: 409 }
      );
    }

    // Los productos pueden repetirse en el carrito: se agrupan por producto.
    const grouped = new Map<string, { quantity: number; notes: string[] }>();
    for (const item of body.items) {
      const current = grouped.get(item.productId) || { quantity: 0, notes: [] };
      current.quantity = Math.min(99, current.quantity + item.quantity);
      if (item.notes?.trim()) current.notes.push(item.notes.trim());
      grouped.set(item.productId, current);
    }

    // 4. Cotización oficial en el servidor (misma lógica que WhatsApp).
    const quote = await createOrderQuote(
      {
        comercio: merchant.name,
        comercioId: merchant.id,
        items: Array.from(grouped.entries()).map(([productId, value]) => ({
          producto: productById.get(productId)?.name || "",
          productoId: productId,
          cantidad: value.quantity,
          notas: value.notes.join(" · ") || undefined,
        })),
        direccionEntrega: body.delivery.address,
        zonaDestino: zone?.name || undefined,
        referencia: body.delivery.reference || undefined,
        latitud: body.delivery.latitude ?? undefined,
        longitud: body.delivery.longitude ?? undefined,
        metodoPago: body.paymentMethod || "EFECTIVO",
        notasCliente: body.notes || undefined,
        nombreCliente: body.customer.name,
      },
      {
        customerId: customer.id,
        source: "APP",
      }
    );

    if (!("quoteId" in quote) || !quote.quoteId) {
      const message =
        (quote as { error?: string }).error ||
        "No se pudo cotizar el pedido. Revisa tu dirección y vuelve a intentar.";
      return NextResponse.json(
        {
          success: false,
          error: message,
          code: (quote as { requiereZona?: boolean }).requiereZona
            ? "ZONE_REQUIRED"
            : "QUOTE_FAILED",
          zones: (quote as { zonasDisponibles?: unknown }).zonasDisponibles || null,
        },
        { status: 409 }
      );
    }

    // 5. Confirmación explícita del usuario en la app + creación atómica.
    const created = await confirmAndCreateOrder(
      {
        quoteId: quote.quoteId,
        clientRequestId,
        customerNotes: body.notes || undefined,
      },
      {
        customerId: customer.id,
        source: "APP",
        confirmationVerified: true,
      }
    );

    if (!created.exitoso || !created.orderId) {
      return NextResponse.json(
        {
          success: false,
          error: created.error || "No se pudo registrar el pedido.",
          code: "CREATE_FAILED",
        },
        { status: 409 }
      );
    }

    const order = await prisma.order.findUnique({
      where: { id: created.orderId },
      include: { merchant: { select: { name: true } }, items: true },
    });
    if (!order) {
      return NextResponse.json(
        {
          success: false,
          error: "El pedido se creó pero no se pudo leer. Revisa tu seguimiento.",
          code: "READ_FAILED",
          orderNumber: created.orderNumber,
        },
        { status: 500 }
      );
    }

    // 6. Aviso de estado por WhatsApp (no bloquea ni puede tumbar el pedido).
    sendOrderStatusNotification(order.id, "RECIBIDO").catch(() => {});

    return NextResponse.json(orderResponse(order, false), { status: 201 });
  } catch (error: any) {
    // Dos reintentos simultáneos pueden chocar en el índice único: gana uno y
    // el otro devuelve el mismo pedido.
    if (error?.code === "P2002" && clientRequestId) {
      const existing = await findExistingOrder(clientRequestId).catch(() => null);
      if (existing) {
        return NextResponse.json(orderResponse(existing, true));
      }
    }

    console.error("[AppOrders] Error al registrar pedido:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          "No pudimos registrar el pedido en este momento. Revisa tu conexión e intenta otra vez.",
        code: "SERVER_ERROR",
      },
      { status: 500 }
    );
  }
}
