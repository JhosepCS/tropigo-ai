import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { accessRideSelect, serializeAccessRide } from "@/lib/rides/access";
import { rideMatchesRiderVehicle } from "@/lib/rides/vehicle";
import { RIDE_OFFER_LEAD_MINUTES } from "@/lib/scheduling/bolivia";

export const dynamic = "force-dynamic";

/**
 * GET /api/repartidor/acceso/[token]/orders
 *
 * Servicios activos del trabajador: pedidos de delivery asignados, ofertas
 * automáticas con vencimiento y carreras de mototaxi (las suyas y las ofertas
 * libres que su vehículo puede tomar). El panel consulta cada pocos segundos
 * para recibir avisos sin recargar.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const rider = await prisma.rider.findUnique({
    where: { accessToken: token },
    select: { id: true, isActive: true, status: true, vehicleType: true, isAvailable: true },
  });

  if (!rider || !rider.isActive || rider.status !== "ACTIVO") {
    return NextResponse.json(
      { error: "Enlace no válido o cuenta en pausa." },
      { status: 404 }
    );
  }

  const now = new Date();
  const rideOfferCutoff = new Date(
    now.getTime() + RIDE_OFFER_LEAD_MINUTES * 60_000
  );

  const [assignedOrders, offeredOrders, myRides, offerRides] = await Promise.all([
    prisma.order.findMany({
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
    }),
    // Ofertas automáticas vigentes para este repartidor. Solo se muestran si
    // sigue libre: si tomó otro servicio, la oferta se descarta.
    rider.isAvailable
      ? prisma.order.findMany({
          where: {
            status: "LISTO_RECOJO",
            assignedRiderId: null,
            offers: {
              some: {
                riderId: rider.id,
                status: "PENDING",
                expiresAt: { gt: now },
              },
            },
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
            offers: {
              where: { riderId: rider.id, status: "PENDING" },
              select: { expiresAt: true },
              take: 1,
            },
          },
          orderBy: { createdAt: "asc" },
        })
      : [],
    // Las carreras ya asignadas nunca se pierden, aunque haya muchas ofertas.
    prisma.rideTrip.findMany({
      where: {
        assignedRiderId: rider.id,
        status: { in: ["CONDUCTOR_ASIGNADO", "EN_CURSO"] },
      },
      select: accessRideSelect,
      orderBy: { createdAt: "asc" },
    }),
    // Ofertas libres: solo si el conductor está libre, su vehículo coincide y
    // la carrera no está programada para más allá de la ventana de oferta.
    rider.isAvailable
      ? prisma.rideTrip.findMany({
          where: {
            status: "SOLICITADO",
            assignedRiderId: null,
            OR: [
              { scheduledFor: null },
              { scheduledFor: { lte: rideOfferCutoff } },
            ],
          },
          select: accessRideSelect,
          orderBy: { createdAt: "asc" },
          take: 20,
        })
      : [],
  ]);

  const rides = [...myRides, ...offerRides].filter(
    (ride) =>
      ride.assignedRiderId === rider.id ||
      (rider.isAvailable &&
        rideMatchesRiderVehicle(rider.vehicleType, ride.vehicleType))
  );

  const serializeOrder = (
    order: (typeof assignedOrders)[number],
    isOffer: boolean,
    offerExpiresAt: string | null
  ) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    isOffer,
    offerExpiresAt,
    deliveryAddressText: order.deliveryAddressText,
    referencePoint: order.referencePoint,
    totalAmount: order.totalAmount,
    deliveryFee: order.deliveryFee,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    riderAcceptedAt: order.riderAcceptedAt?.toISOString() || null,
    riderArrivedAt: order.riderArrivedAt?.toISOString() || null,
    scheduledFor: order.scheduledFor?.toISOString() || null,
    isGift: order.isGift,
    recipientName: order.isGift ? order.recipientName : null,
    tipAmount: order.tipAmount,
    requiresDeliveryPin: Boolean(order.deliveryPin),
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
  });

  return NextResponse.json(
    {
      orders: [
        ...assignedOrders.map((order) => serializeOrder(order, false, null)),
        ...offeredOrders.map((order) =>
          serializeOrder(
            order,
            true,
            order.offers[0]?.expiresAt?.toISOString() || null
          )
        ),
      ],
      rides: rides.map(serializeAccessRide),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
