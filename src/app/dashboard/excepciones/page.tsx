import Link from "next/link";
import {
  ArrowRight,
  Clock3,
  Phone,
  ShoppingBag,
  TriangleAlert,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { ExcepcionesAutoRefresh } from "./excepciones-auto-refresh";

export const dynamic = "force-dynamic";

const EXCEPTION_COPY: Record<
  string,
  { label: string; hint: string; tone: string }
> = {
  SIN_RIDER: {
    label: "Sin repartidor",
    hint: "No hay repartidores libres. Asigna uno manualmente en Pedidos o reactiva la flota.",
    tone: "border-[#F3E2A8] bg-[#FDF2CC] text-[#7A5200]",
  },
  SIN_ACEPTACION: {
    label: "Sin aceptación",
    hint: "Se ofreció a 3 repartidores y ninguno aceptó. Reasigna desde Pedidos.",
    tone: "border-[#F3D3C4] bg-[#FBEADF] text-[#A63C06]",
  },
  COMERCIO_NO_CONFIRMA: {
    label: "Comercio sin confirmar",
    hint: "El comercio no confirmó el pedido en 10 minutos. Llama al comercio o confírmalo en Pedidos.",
    tone: "border-[#E0CBE2] bg-[#F4ECF5] text-[#402B42]",
  },
};

const DEFAULT_EXCEPTION = {
  label: "Excepción de despacho",
  hint: "El pedido necesita revisión manual en Pedidos.",
  tone: "border-[#EDE4D7] bg-[#FAF7F2] text-[#402B42]",
};

const STATUS_LABELS: Record<string, string> = {
  RECIBIDO: "Recibido",
  EN_PREPARACION: "En preparación",
  LISTO_RECOJO: "Listo para recojo",
  ASIGNADO: "Asignado",
  EN_CAMINO: "En camino",
};

function waitingLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return `${days} d`;
}

export default async function ExcepcionesPage() {
  const now = new Date();

  const orders = await prisma.order.findMany({
    where: {
      dispatchEscalatedAt: { not: null },
      status: { notIn: ["ENTREGADO", "CANCELADO"] },
    },
    include: {
      merchant: { select: { name: true, phone: true } },
      customer: { select: { name: true, phone: true } },
      assignedRider: { select: { name: true } },
    },
    orderBy: { dispatchEscalatedAt: "asc" },
    take: 100,
  });

  const oldestMinutes = orders.length
    ? Math.max(
        0,
        Math.floor(
          (now.getTime() -
            (orders[0].dispatchEscalatedAt || orders[0].updatedAt).getTime()) /
            60000
        )
      )
    : 0;

  return (
    <div className="space-y-5">
      <ExcepcionesAutoRefresh />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-[#1E1620]">
              Cola de Excepciones
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                orders.length > 0
                  ? "bg-[#FBEADF] text-[#A63C06]"
                  : "bg-[#EAF3EC] text-[#004D2E]"
              }`}
            >
              {orders.length} {orders.length === 1 ? "pendiente" : "pendientes"}
            </span>
          </div>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#786673]">
            Pedidos que necesitan atención humana porque el despacho automático
            no pudo cerrarlos. Salen de esta lista cuando avanzan de estado o se
            cancelan.
          </p>
        </div>

        <Link
          href="/dashboard/pedidos"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#402B42] px-4 text-xs font-bold text-white transition-colors hover:bg-[#573B59] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#402B42] focus-visible:ring-offset-2"
        >
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          Ir a Pedidos
        </Link>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D8CEC4] bg-white px-5 py-10 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EAF3EC] text-[#004D2E]">
            <TriangleAlert className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-[#1E1620]">
            Sin excepciones pendientes
          </p>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#786673]">
            Todos los pedidos listos tienen oferta activa o ya fueron tomados.
            Esta pantalla se actualiza cada 15 segundos.
          </p>
        </div>
      ) : (
        <>
          <p className="text-[11px] font-semibold text-[#786673]">
            El más antiguo lleva {waitingLabel(oldestMinutes)} en cola. Se
            actualiza cada 15 segundos.
          </p>

          <ul className="space-y-3">
            {orders.map((order) => {
              const copy =
                EXCEPTION_COPY[order.dispatchException || ""] ||
                DEFAULT_EXCEPTION;
              const escalatedAt =
                order.dispatchEscalatedAt || order.updatedAt;
              const minutes = Math.max(
                1,
                Math.floor((now.getTime() - escalatedAt.getTime()) / 60000)
              );
              const createdMinutes = Math.max(
                1,
                Math.floor((now.getTime() - order.createdAt.getTime()) / 60000)
              );

              return (
                <li
                  key={order.id}
                  className="rounded-2xl border border-[#EDE4D7] bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold text-[#1E1620]">
                        {order.orderNumber}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${copy.tone}`}
                      >
                        {copy.label}
                      </span>
                      <span className="rounded-full bg-[#FAF7F2] px-2 py-0.5 text-[11px] font-semibold text-[#5F4B66]">
                        {STATUS_LABELS[order.status] || order.status}
                      </span>
                    </div>
                    <div className="text-right text-[11px] font-semibold leading-snug text-[#786673]">
                      <span className="flex items-center justify-end gap-1">
                        <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                        En cola hace {waitingLabel(minutes)}
                      </span>
                      <span className="block">
                        Creado hace {waitingLabel(createdMinutes)}
                      </span>
                    </div>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-[#5F4B66]">
                    {copy.hint}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[#786673]">
                    <span>
                      <span className="font-semibold text-[#402B42]">
                        Comercio:
                      </span>{" "}
                      {order.merchant?.name || "Sin comercio"}
                    </span>
                    {order.merchant?.phone && (
                      <a
                        href={`tel:${order.merchant.phone}`}
                        className="inline-flex min-h-8 items-center gap-1 font-semibold text-[#402B42] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#402B42]"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        {order.merchant.phone}
                      </a>
                    )}
                    <span>
                      <span className="font-semibold text-[#402B42]">
                        Cliente:
                      </span>{" "}
                      {order.customer?.name || "Cliente"}
                    </span>
                    <span>
                      <span className="font-semibold text-[#402B42]">
                        Total:
                      </span>{" "}
                      Bs. {Number(order.totalAmount || 0).toFixed(2)}
                    </span>
                    {order.assignedRider?.name && (
                      <span>
                        <span className="font-semibold text-[#402B42]">
                          Repartidor:
                        </span>{" "}
                        {order.assignedRider.name.replace(/^\[DEMO\]\s*/i, "")}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex justify-end">
            <Link
              href="/dashboard/pedidos"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E0CBE2] bg-white px-4 text-xs font-bold text-[#402B42] transition-colors hover:bg-[#F4ECF5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#402B42] focus-visible:ring-offset-2"
            >
              Gestionar en Pedidos
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
