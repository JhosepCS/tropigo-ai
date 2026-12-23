import { PhoneCall, ShieldAlert, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import {
  SeguridadAutoRefresh,
} from "./seguridad-auto-refresh";
import {
  SeguridadClient,
  type CrmSafetyAlert,
} from "./seguridad-client";

export const dynamic = "force-dynamic";

const OPEN_STATUSES = ["ABIERTA", "EN_ATENCION"];

function serializeAlert(alert: {
  id: string;
  category: string;
  status: string;
  message: string | null;
  latitude: number | null;
  longitude: number | null;
  resolutionNote: string | null;
  createdAt: Date;
  attendedAt: Date | null;
  attendedByUser: { name: string | null } | null;
  customer: { name: string | null; phone: string | null } | null;
  order: {
    id: string;
    orderNumber: string;
    status: string;
    assignedRider: { name: string; phone: string | null } | null;
  } | null;
  rideTrip: {
    id: string;
    tripNumber: string;
    status: string;
    assignedRider: { name: string; phone: string | null } | null;
  } | null;
}): CrmSafetyAlert {
  const rider = alert.order?.assignedRider || alert.rideTrip?.assignedRider || null;
  return {
    id: alert.id,
    category: alert.category,
    status: alert.status,
    message: alert.message,
    latitude: alert.latitude,
    longitude: alert.longitude,
    resolutionNote: alert.resolutionNote,
    createdAt: alert.createdAt.toISOString(),
    attendedAt: alert.attendedAt?.toISOString() || null,
    attendedByName: alert.attendedByUser?.name || null,
    customerName: alert.customer?.name || "Cliente",
    customerPhone: alert.customer?.phone || null,
    serviceLabel: alert.order
      ? `Pedido ${alert.order.orderNumber}`
      : alert.rideTrip
        ? `Viaje ${alert.rideTrip.tripNumber}`
        : null,
    serviceHref: alert.order
      ? "/dashboard/pedidos"
      : alert.rideTrip
        ? "/dashboard/movilidad"
        : null,
    serviceStatus: alert.order?.status || alert.rideTrip?.status || null,
    riderName: rider?.name || null,
    riderPhone: rider?.phone || null,
  };
}

export default async function SeguridadPage() {
  const [openAlerts, resolvedAlerts] = await Promise.all([
    prisma.safetyAlert.findMany({
      where: { status: { in: OPEN_STATUSES } },
      orderBy: { createdAt: "asc" },
      take: 100,
      include: {
        customer: { select: { name: true, phone: true } },
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            assignedRider: { select: { name: true, phone: true } },
          },
        },
        rideTrip: {
          select: {
            id: true,
            tripNumber: true,
            status: true,
            assignedRider: { select: { name: true, phone: true } },
          },
        },
        attendedByUser: { select: { name: true } },
      },
    }),
    prisma.safetyAlert.findMany({
      where: { status: "RESUELTA" },
      orderBy: { attendedAt: "desc" },
      take: 30,
      include: {
        customer: { select: { name: true, phone: true } },
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            assignedRider: { select: { name: true, phone: true } },
          },
        },
        rideTrip: {
          select: {
            id: true,
            tripNumber: true,
            status: true,
            assignedRider: { select: { name: true, phone: true } },
          },
        },
        attendedByUser: { select: { name: true } },
      },
    }),
  ]);

  const open = openAlerts.map(serializeAlert);
  const resolved = resolvedAlerts.map(serializeAlert);
  const sosOpen = open.filter((alert) => alert.category === "SOS").length;

  return (
    <div className="space-y-5">
      <SeguridadAutoRefresh />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-[#1E1620]">
              Seguridad y Alertas
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                open.length > 0
                  ? "bg-[#FBE4DF] text-[#9B1C1C]"
                  : "bg-[#EAF3EC] text-[#004D2E]"
              }`}
            >
              {open.length} {open.length === 1 ? "abierta" : "abiertas"}
            </span>
            {sosOpen > 0 && (
              <span className="rounded-full bg-[#9B1C1C] px-2.5 py-0.5 text-[11px] font-bold text-white">
                {sosOpen} SOS
              </span>
            )}
          </div>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#786673]">
            Alertas SOS e incidentes enviados por los clientes desde la app
            durante un pedido o viaje activo. Si hay un SOS abierto, llama al
            cliente y al repartidor de inmediato; si hay riesgo, coordina con la
            Policía (110). La lista se actualiza cada 10 segundos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="tel:110"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#F3C4BC] bg-[#FBE4DF] px-4 text-xs font-bold text-[#9B1C1C] hover:bg-[#f8d6d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9B1C1C]"
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            Emergencias 110
          </a>
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-[#9B1C1C]" aria-hidden="true" />
          <h3 className="font-display text-sm font-bold text-[#1E1620]">
            Abiertas y en atención
          </h3>
        </div>
        <SeguridadClient alerts={open} mode="open" />
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#004D2E]" aria-hidden="true" />
          <h3 className="font-display text-sm font-bold text-[#1E1620]">
            Resueltas recientes
          </h3>
        </div>
        <SeguridadClient alerts={resolved} mode="resolved" />
      </section>
    </div>
  );
}
