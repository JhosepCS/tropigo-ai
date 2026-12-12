import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { RiderAccessClient } from "./rider-access-client";
import { accessRideSelect, serializeAccessRide } from "@/lib/rides/access";
import { rideMatchesRiderVehicle } from "@/lib/rides/vehicle";
import { AlertTriangle, Clock3, MessageCircle, Power, ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "TropiGO Driver · Mi panel",
  description: "Radar de carreras, servicios en curso, ganancias y perfil.",
};

function supportUrl() {
  return "https://wa.me/59157770679";
}

/**
 * Bolivia no cambia de horario: UTC-4 todo el año. Estos límites se calculan
 * con ese desplazamiento para que "hoy" y "esta semana" coincidan con la hora
 * que ve el repartidor, aunque el servidor esté en UTC.
 */
const BOLIVIA_OFFSET_MS = 4 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_LABELS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function startOfBoliviaDay(date = new Date()): Date {
  const shifted = new Date(date.getTime() - BOLIVIA_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() + BOLIVIA_OFFSET_MS);
}

function startOfBoliviaWeek(date = new Date()): Date {
  const dayStart = startOfBoliviaDay(date);
  const shifted = new Date(dayStart.getTime() - BOLIVIA_OFFSET_MS);
  const daysSinceMonday = (shifted.getUTCDay() + 6) % 7;
  return new Date(dayStart.getTime() - daysSinceMonday * DAY_MS);
}

function boliviaDayKey(date: Date): string {
  return new Date(date.getTime() - BOLIVIA_OFFSET_MS)
    .toISOString()
    .slice(0, 10);
}

export default async function RiderAccessPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const rider = await prisma.rider.findUnique({
    where: { accessToken: token },
    include: { city: { select: { name: true } } },
  });

  if (!rider) {
    return (
      <AccessShell title="Enlace no válido">
        <div className="rounded-3xl border border-[#E0CBE2] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-black text-[#1E1620]">
            Este enlace ya no está activo
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#52434E]">
            Puede que TropiGO haya regenerado tu acceso por seguridad. Pide tu
            enlace nuevo por WhatsApp y lo recibirás al instante.
          </p>
          <a
            href={supportUrl()}
            target="_blank"
            rel="noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#402B42] px-5 py-3 text-sm font-bold text-white"
          >
            <MessageCircle className="h-4 w-4" />
            Pedir mi enlace
          </a>
        </div>
      </AccessShell>
    );
  }

  if (rider.status !== "ACTIVO" || !rider.isActive) {
    const paused = rider.status === "ACTIVO" && !rider.isActive;
    const rejected = rider.status === "RECHAZADO" || rider.status === "SUSPENDIDO";
    return (
      <AccessShell title={paused ? "Cuenta en pausa" : "Registro en revisión"}>
        <div className="rounded-3xl border border-[#E0CBE2] bg-white p-8 text-center shadow-sm">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
              paused
                ? "bg-slate-100 text-slate-600"
                : rejected
                ? "bg-red-50 text-red-600"
                : "bg-amber-50 text-amber-600"
            }`}
          >
            {paused ? (
              <Power className="h-7 w-7" />
            ) : rejected ? (
              <AlertTriangle className="h-7 w-7" />
            ) : (
              <Clock3 className="h-7 w-7" />
            )}
          </div>
          <h1 className="mt-4 text-xl font-black text-[#1E1620]">
            {paused
              ? `Hola ${rider.name.split(" ")[0]}, tu cuenta está en pausa`
              : rejected
              ? "Tu registro no está activo"
              : `Hola ${rider.name.split(" ")[0]}, estamos revisando tu registro`}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#52434E]">
            {paused
              ? "La central de TropiGO te desconectó por ahora. Cuando te vuelvan a encender, este mismo enlace funcionará y recibirás carreras por WhatsApp."
              : rejected
              ? "Un operador de TropiGO revisará tu caso. Escríbenos por WhatsApp para conocer el motivo o volver a postularte."
              : "Un operador de TropiGO validará tus datos y tu vehículo. Apenas esté aprobado, este mismo enlace se activará y te llegarán las carreras por WhatsApp."}
          </p>
          <a
            href={supportUrl()}
            target="_blank"
            rel="noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#402B42] px-5 py-3 text-sm font-bold text-white"
          >
            <MessageCircle className="h-4 w-4" />
            Hablar con TropiGO
          </a>
        </div>
      </AccessShell>
    );
  }

  const startOfDay = startOfBoliviaDay();
  const weekStart = startOfBoliviaWeek();

  const [
    activeOrders,
    completedOrdersWeek,
    assignedRides,
    offerRides,
    completedRidesWeek,
  ] = await Promise.all([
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
      // Todo lo entregado en la semana: sirve para "hoy" y para el resumen
      // semanal del panel, sin consultar la base dos veces.
      prisma.order.findMany({
        where: {
          assignedRiderId: rider.id,
          status: "ENTREGADO",
          updatedAt: { gte: weekStart },
        },
        select: {
          id: true,
          orderNumber: true,
          deliveryFee: true,
          deliveryAddressText: true,
          updatedAt: true,
        },
        orderBy: { updatedAt: "desc" },
        take: 200,
      }),
      prisma.rideTrip.findMany({
        where: {
          assignedRiderId: rider.id,
          status: { in: ["CONDUCTOR_ASIGNADO", "EN_CURSO"] },
        },
        select: accessRideSelect,
        orderBy: { createdAt: "asc" },
      }),
      rider.isAvailable
        ? prisma.rideTrip.findMany({
            where: { status: "SOLICITADO", assignedRiderId: null },
            select: accessRideSelect,
            orderBy: { createdAt: "asc" },
            take: 20,
          })
        : [],
      prisma.rideTrip.findMany({
        where: {
          assignedRiderId: rider.id,
          status: "FINALIZADO",
          updatedAt: { gte: weekStart },
        },
        select: {
          id: true,
          tripNumber: true,
          fareAmount: true,
          originAddress: true,
          destinationAddress: true,
          updatedAt: true,
        },
        orderBy: { updatedAt: "desc" },
        take: 200,
      }),
    ]);

  const completedToday = completedOrdersWeek.filter(
    (order) => order.updatedAt >= startOfDay
  );
  const completedRidesToday = completedRidesWeek.filter(
    (ride) => ride.updatedAt >= startOfDay
  );

  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart.getTime() + index * DAY_MS);
    return {
      key: boliviaDayKey(date),
      label: WEEK_LABELS[index],
      amount: 0,
      count: 0,
    };
  });

  for (const order of completedOrdersWeek) {
    const day = weekDays.find(
      (item) => item.key === boliviaDayKey(order.updatedAt)
    );
    if (!day) continue;
    day.amount += Number(order.deliveryFee || 0);
    day.count += 1;
  }

  for (const ride of completedRidesWeek) {
    const day = weekDays.find(
      (item) => item.key === boliviaDayKey(ride.updatedAt)
    );
    if (!day) continue;
    day.amount += Number(ride.fareAmount || 0);
    day.count += 1;
  }

  const activeRides = [
    ...assignedRides,
    ...offerRides.filter((ride) =>
      rideMatchesRiderVehicle(rider.vehicleType, ride.vehicleType)
    ),
  ];

  return (
    <AccessShell title="Mi panel de repartidor">
      <RiderAccessClient
        token={token}
        rider={{
          id: rider.id,
          name: rider.name,
          phone: rider.phone,
          status: rider.status,
          vehicleType: rider.vehicleType,
          plateNumber: rider.plateNumber,
          cityName: rider.city?.name || "Ivirgarzama",
          rating: rider.rating,
          earnedBalance: rider.earnedBalance,
          totalDeliveries: rider.totalDeliveries,
          totalRides: rider.totalRides,
        }}
        weekDays={weekDays}
        todayKey={boliviaDayKey(new Date())}
        initialOrders={activeOrders.map((order) => ({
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
        }))}
        completedToday={completedToday.map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          deliveryFee: order.deliveryFee,
          deliveryAddressText: order.deliveryAddressText,
          deliveredAt: order.updatedAt.toISOString(),
        }))}
        initialRides={activeRides.map(serializeAccessRide)}
        completedRidesToday={completedRidesToday.map((ride) => ({
          id: ride.id,
          tripNumber: ride.tripNumber,
          fareAmount: ride.fareAmount,
          originAddress: ride.originAddress,
          destinationAddress: ride.destinationAddress,
          finishedAt: ride.updatedAt.toISOString(),
        }))}
      />
    </AccessShell>
  );
}

function AccessShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-[#FBF7F1] pb-10 text-[#1E1620]">
      <header className="bg-[#402B42] text-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-sm font-black">
              TG
            </span>
            <span className="text-sm font-black tracking-tight">TropiGO</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#F2E6F3]">
            <ShieldCheck className="h-3 w-3" />
            Acceso seguro
          </span>
        </div>
      </header>
      <div className="mx-auto max-w-2xl px-4 pt-5">
        <h1 className="sr-only">{title}</h1>
        {children}
      </div>
    </main>
  );
}
