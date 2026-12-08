import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * GET /api/comercio/acceso/[token]/orders
 *
 * Pedidos activos del comercio para el panel de cocina. Se consulta cada
 * pocos segundos para que un pedido nuevo aparezca y suene sin recargar la
 * página completa. El token es la credencial del comercio.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const merchant = await prisma.merchant.findUnique({
    where: { accessToken: token },
    select: { id: true },
  });

  if (!merchant) {
    return NextResponse.json({ error: "Enlace no válido." }, { status: 404 });
  }

  const orders = await prisma.order.findMany({
    where: {
      merchantId: merchant.id,
      status: {
        in: ["RECIBIDO", "EN_PREPARACION", "LISTO_RECOJO", "ASIGNADO", "EN_CAMINO"],
      },
    },
    include: {
      customer: { select: { name: true, phone: true } },
      assignedRider: { select: { name: true, phone: true } },
      items: true,
    },
    orderBy: { createdAt: "asc" },
    take: 40,
  });

  return NextResponse.json(
    {
      orders: orders.map((order) => ({
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        createdAt: order.createdAt.toISOString(),
        totalAmount: order.totalAmount,
        deliveryFee: order.deliveryFee,
        paymentMethod: order.paymentMethod,
        deliveryAddressText: order.deliveryAddressText,
        referencePoint: order.referencePoint,
        customerNotes: order.customerNotes || order.notes || null,
        customerName: order.customer?.name || "Cliente",
        customerPhone: order.customer?.phone || null,
        riderName: order.assignedRider?.name?.replace(/^\[DEMO\]\s*/i, "") || null,
        items: order.items.map((item) => ({
          name: item.productName,
          quantity: item.quantity,
          variantName: item.variantName,
          subtotal: item.subtotal,
          specialInstructions: item.specialInstructions,
        })),
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
