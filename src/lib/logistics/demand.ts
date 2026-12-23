import { prisma } from "@/lib/prisma";
import { getBoliviaHour } from "@/lib/scheduling/bolivia";

/**
 * Foto de demanda de los últimos 7 días para decidir dónde ubicar riders,
 * qué zonas empujar con promociones y qué horas necesitan más flota.
 * Se calcula en vivo con consultas acotadas; no requiere tablas nuevas.
 */

export interface DemandZoneRow {
  zoneId: string | null;
  zoneName: string;
  orders: number;
  rides: number;
  total: number;
  revenue: number;
}

export interface DemandSnapshot {
  windowDays: number;
  totalOrders: number;
  totalRides: number;
  ordersRevenue: number;
  ridesRevenue: number;
  ordersToday: number;
  ridesToday: number;
  cancelledLast7d: number;
  zones: DemandZoneRow[];
  peakHours: Array<{ hour: number; label: string; count: number }>;
  riders: {
    active: number;
    available: number;
    busy: number;
    byVehicle: Array<{ vehicleType: string; count: number }>;
  };
  upcomingOrders: Array<{
    id: string;
    orderNumber: string;
    scheduledFor: string;
    merchantName: string;
    isGift: boolean;
    customerName: string | null;
  }>;
  upcomingRides: Array<{
    id: string;
    tripNumber: string;
    scheduledFor: string;
    originAddress: string;
    destinationAddress: string;
    vehicleType: string;
  }>;
  generatedAt: string;
}

const HOUR_LABELS = [
  "00:00–01:00",
  "01:00–02:00",
  "02:00–03:00",
  "03:00–04:00",
  "04:00–05:00",
  "05:00–06:00",
  "06:00–07:00",
  "07:00–08:00",
  "08:00–09:00",
  "09:00–10:00",
  "10:00–11:00",
  "11:00–12:00",
  "12:00–13:00",
  "13:00–14:00",
  "14:00–15:00",
  "15:00–16:00",
  "16:00–17:00",
  "17:00–18:00",
  "18:00–19:00",
  "19:00–20:00",
  "20:00–21:00",
  "21:00–22:00",
  "22:00–23:00",
  "23:00–00:00",
];

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function getDemandSnapshot(
  now: Date = new Date()
): Promise<DemandSnapshot> {
  const windowDays = 7;
  const since = new Date(now.getTime() - windowDays * 24 * 60 * 60 * 1000);
  const dayStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const upcomingLimit = new Date(now.getTime() + 72 * 60 * 60 * 1000);

  const [orders, rides, cancelledOrders, cancelledRides, riders, upcomingOrders, upcomingRides] =
    await Promise.all([
      prisma.order.findMany({
        where: { createdAt: { gte: since }, status: { not: "CANCELADO" } },
        select: {
          createdAt: true,
          totalAmount: true,
          discountAmount: true,
          deliveryZoneId: true,
          deliveryZone: { select: { name: true } },
        },
        take: 2000,
      }),
      prisma.rideTrip.findMany({
        where: { createdAt: { gte: since }, status: { not: "CANCELADO" } },
        select: {
          createdAt: true,
          fareAmount: true,
          originZoneId: true,
          originZone: { select: { name: true } },
        },
        take: 2000,
      }),
      prisma.order.count({
        where: { createdAt: { gte: since }, status: "CANCELADO" },
      }),
      prisma.rideTrip.count({
        where: { createdAt: { gte: since }, status: "CANCELADO" },
      }),
      prisma.rider.findMany({
        where: { isActive: true, status: "ACTIVO" },
        select: { isAvailable: true, vehicleType: true },
      }),
      prisma.order.findMany({
        where: {
          status: "PROGRAMADO",
          scheduledFor: { not: null, lte: upcomingLimit },
        },
        orderBy: { scheduledFor: "asc" },
        take: 10,
        select: {
          id: true,
          orderNumber: true,
          scheduledFor: true,
          isGift: true,
          customer: { select: { name: true } },
          merchant: { select: { name: true } },
        },
      }),
      prisma.rideTrip.findMany({
        where: {
          status: "SOLICITADO",
          assignedRiderId: null,
          scheduledFor: { not: null, lte: upcomingLimit },
        },
        orderBy: { scheduledFor: "asc" },
        take: 10,
        select: {
          id: true,
          tripNumber: true,
          scheduledFor: true,
          originAddress: true,
          destinationAddress: true,
          vehicleType: true,
        },
      }),
    ]);

  const zoneMap = new Map<string, DemandZoneRow>();
  const bumpZone = (
    zoneId: string | null,
    zoneName: string,
    kind: "order" | "ride",
    amount: number
  ) => {
    const key = zoneId || "__sin_zona__";
    const row =
      zoneMap.get(key) ||
      ({
        zoneId: zoneId || null,
        zoneName,
        orders: 0,
        rides: 0,
        total: 0,
        revenue: 0,
      } satisfies DemandZoneRow);
    if (kind === "order") row.orders += 1;
    else row.rides += 1;
    row.total += 1;
    row.revenue = round2(row.revenue + Math.max(0, Number(amount) || 0));
    zoneMap.set(key, row);
  };

  const hourCounts = new Array<number>(24).fill(0);
  let ordersRevenue = 0;
  let ordersToday = 0;

  for (const order of orders) {
    ordersRevenue += Math.max(
      0,
      Number(order.totalAmount || 0) - Number(order.discountAmount || 0)
    );
    if (order.createdAt >= dayStart) ordersToday += 1;
    hourCounts[getBoliviaHour(order.createdAt)] += 1;
    bumpZone(
      order.deliveryZoneId,
      order.deliveryZone?.name || "Sin zona (pedido)",
      "order",
      order.totalAmount
    );
  }

  let ridesRevenue = 0;
  let ridesToday = 0;
  for (const ride of rides) {
    ridesRevenue += Math.max(0, Number(ride.fareAmount || 0));
    if (ride.createdAt >= dayStart) ridesToday += 1;
    hourCounts[getBoliviaHour(ride.createdAt)] += 1;
    bumpZone(
      ride.originZoneId,
      ride.originZone?.name || "Sin zona (viaje)",
      "ride",
      ride.fareAmount
    );
  }

  const zones = [...zoneMap.values()].sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return b.revenue - a.revenue;
  });

  const peakHours = hourCounts
    .map((count, hour) => ({ hour, label: HOUR_LABELS[hour], count }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  const byVehicleMap = new Map<string, number>();
  let available = 0;
  for (const rider of riders) {
    if (rider.isAvailable) available += 1;
    byVehicleMap.set(
      rider.vehicleType,
      (byVehicleMap.get(rider.vehicleType) || 0) + 1
    );
  }

  return {
    windowDays,
    totalOrders: orders.length,
    totalRides: rides.length,
    ordersRevenue: round2(ordersRevenue),
    ridesRevenue: round2(ridesRevenue),
    ordersToday,
    ridesToday,
    cancelledLast7d: cancelledOrders + cancelledRides,
    zones,
    peakHours,
    riders: {
      active: riders.length,
      available,
      busy: Math.max(0, riders.length - available),
      byVehicle: [...byVehicleMap.entries()]
        .map(([vehicleType, count]) => ({ vehicleType, count }))
        .sort((a, b) => b.count - a.count),
    },
    upcomingOrders: upcomingOrders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      scheduledFor: (order.scheduledFor as Date).toISOString(),
      merchantName: (order.merchant?.name || "Comercio").replace(
        /^\[DEMO\]\s*/i,
        ""
      ),
      isGift: order.isGift,
      customerName: order.customer?.name || null,
    })),
    upcomingRides: upcomingRides.map((ride) => ({
      id: ride.id,
      tripNumber: ride.tripNumber,
      scheduledFor: (ride.scheduledFor as Date).toISOString(),
      originAddress: ride.originAddress,
      destinationAddress: ride.destinationAddress,
      vehicleType: ride.vehicleType,
    })),
    generatedAt: now.toISOString(),
  };
}
