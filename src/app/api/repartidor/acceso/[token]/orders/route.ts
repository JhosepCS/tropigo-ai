import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * GET /api/repartidor/acceso/[token]/orders
 *
 * Carreras activas del repartidor. El panel las consulta cada pocos segundos
 * para recibir asignaciones nuevas sin recargar la página.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const rider = await prisma.rider.findUnique({
    where: { accessToken: token },
    select: { id: true, isActive: true, status: true },
  });

  if (!rider || !rider.isActive || rider.status !== "ACTIVO") {
    return NextResponse.json(
      { error: "Enlace no válido o cuenta en pausa." },
      { status: 404 }
    );
  }

  const orders = await prisma.order.findMany({
    where: {
      assignedRiderId: rider.id,
      status: { in: ["ASIGNADO", "EN_CAMINO"] },
    },
    include: {
      customer: { select: { name: true, phone: true } },
      merchant: {
        select: {
          name: true,
          address: true,
          phone: true,
          latitude: true,
          longitude: true,
        },
      },
      items: true,
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json(
    {
      orders: orders.map((order) => ({
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        deliveryAddressText: order.deliveryAddressText,
        referencePoint: order.referencePoint,
        totalAmount: order.totalAmount,
        deliveryFee: order.deliveryFee,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        riderAcceptedAt: order.riderAcceptedAt?.toISOString() || null,
        riderArrivedAt: order.riderArrivedAt?.toISOString() || null,
        customerName: order.customer?.name || "Cliente",
        customerPhone: order.customer?.phone || null,
        merchantName: order.merchant?.name || "Comercio",
        merchantAddress: order.merchant?.address || null,
        merchantPhone: order.merchant?.phone || null,
        merchantLatitude: order.merchant?.latitude ?? null,
        merchantLongitude: order.merchant?.longitude ?? null,
        customerLatitude: order.latitude ?? null,
        customerLongitude: order.longitude ?? null,
        items: order.items.map((item) => ({
          name: item.productName,
          quantity: item.quantity,
        })),
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
