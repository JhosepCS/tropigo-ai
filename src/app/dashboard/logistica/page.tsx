import Link from "next/link";
import {
  Bike,
  CalendarClock,
  Clock3,
  Gift,
  MapPin,
  ShoppingBag,
  TrendingUp,
  Users,
} from "lucide-react";
import { getDemandSnapshot } from "@/lib/logistics/demand";
import { formatBoliviaDateTime } from "@/lib/scheduling/bolivia";
import { LogisticaAutoRefresh } from "./logistica-auto-refresh";

export const dynamic = "force-dynamic";

function money(value: number): string {
  return `Bs ${Number(value || 0).toFixed(2)}`;
}

export default async function LogisticaPage() {
  const snapshot = await getDemandSnapshot();

  return (
    <div className="space-y-5">
      <LogisticaAutoRefresh />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#1E1620]">
            Logística y Demanda
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#786673]">
            Foto de los últimos {snapshot.windowDays} días para decidir dónde
            ubicar riders, qué zonas empujar con promociones y qué horas
            necesitan más flota. Se actualiza cada minuto.
          </p>
        </div>
        <Link
          href="/dashboard/movilidad"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#402B42] px-4 text-xs font-bold text-white transition-colors hover:bg-[#573B59] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#402B42] focus-visible:ring-offset-2"
        >
          <Bike className="h-4 w-4" aria-hidden="true" />
          Ir a Movilidad
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          icon={<ShoppingBag className="h-4 w-4" aria-hidden="true" />}
          label="Pedidos (7 días)"
          value={String(snapshot.totalOrders)}
          hint={`${snapshot.ordersToday} en las últimas 24 h · ${money(
            snapshot.ordersRevenue
          )}`}
        />
        <KpiCard
          icon={<Bike className="h-4 w-4" aria-hidden="true" />}
          label="Viajes (7 días)"
          value={String(snapshot.totalRides)}
          hint={`${snapshot.ridesToday} en las últimas 24 h · ${money(
            snapshot.ridesRevenue
          )}`}
        />
        <KpiCard
          icon={<Users className="h-4 w-4" aria-hidden="true" />}
          label="Riders disponibles"
          value={`${snapshot.riders.available}/${snapshot.riders.active}`}
          hint={`${snapshot.riders.busy} en servicio`}
        />
        <KpiCard
          icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
          label="Cancelados (7 días)"
          value={String(snapshot.cancelledLast7d)}
          hint="Pedidos y viajes cancelados"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#402B42]" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold text-[#1E1620]">
              Demanda por zona
            </h3>
          </div>
          {snapshot.zones.length === 0 ? (
            <p className="mt-4 text-xs text-[#786673]">
              Sin pedidos ni viajes en el periodo.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[11px] uppercase tracking-wide text-[#786673]">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Zona</th>
                    <th className="py-2 pr-3 text-right font-semibold">
                      Pedidos
                    </th>
                    <th className="py-2 pr-3 text-right font-semibold">
                      Viajes
                    </th>
                    <th className="py-2 text-right font-semibold">Ingresos</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.zones.map((zone) => (
                    <tr
                      key={zone.zoneId || zone.zoneName}
                      className="border-t border-[#F2E9DE]"
                    >
                      <td className="py-2 pr-3 font-semibold text-[#1E1620]">
                        {zone.zoneName}
                      </td>
                      <td className="py-2 pr-3 text-right text-[#5F4B66]">
                        {zone.orders}
                      </td>
                      <td className="py-2 pr-3 text-right text-[#5F4B66]">
                        {zone.rides}
                      </td>
                      <td className="py-2 text-right font-semibold text-[#1E1620]">
                        {money(zone.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
          <div className="flex items-center gap-2">
            <Clock3 className="h-4 w-4 text-[#402B42]" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold text-[#1E1620]">
              Horas pico (hora Bolivia)
            </h3>
          </div>
          {snapshot.peakHours.length === 0 ? (
            <p className="mt-4 text-xs text-[#786673]">
              Sin actividad suficiente para calcular horas pico.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {snapshot.peakHours.map((row) => {
                const max = snapshot.peakHours[0]?.count || 1;
                return (
                  <li key={row.hour} className="text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#1E1620]">
                        {row.label}
                      </span>
                      <span className="text-[#5F4B66]">
                        {row.count} servicio{row.count === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#FAF7F2]">
                      <div
                        className="h-full rounded-full bg-[#004D2E]"
                        style={{
                          width: `${Math.max(
                            8,
                            Math.round((row.count / max) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {snapshot.riders.byVehicle.map((row) => (
              <span
                key={row.vehicleType}
                className="rounded-full bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-semibold text-[#5F4B66]"
              >
                {row.vehicleType}: {row.count}
              </span>
            ))}
          </div>
        </section>
      </div>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
          <div className="flex items-center gap-2">
            <CalendarClock
              className="h-4 w-4 text-[#402B42]"
              aria-hidden="true"
            />
            <h3 className="font-display text-sm font-bold text-[#1E1620]">
              Pedidos programados (próximas 72 h)
            </h3>
          </div>
          {snapshot.upcomingOrders.length === 0 ? (
            <p className="mt-3 text-xs text-[#786673]">
              No hay pedidos programados pendientes. Los pedidos se activan
              solos ~20 minutos antes de su hora.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {snapshot.upcomingOrders.map((order) => (
                <li
                  key={order.id}
                  className="rounded-xl bg-[#FAF7F2] px-3 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#1E1620]">
                      {order.orderNumber} · {order.merchantName}
                      {order.isGift && (
                        <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-[#F4ECF5] px-2 py-0.5 text-[11px] font-semibold text-[#402B42]">
                          <Gift className="h-3 w-3" aria-hidden="true" />
                          Regalo
                        </span>
                      )}
                    </span>
                    <span className="font-semibold text-[#402B42]">
                      {order.scheduledFor
                        ? formatBoliviaDateTime(order.scheduledFor)
                        : ""}
                    </span>
                  </div>
                  {order.customerName && (
                    <p className="mt-1 text-[11px] text-[#786673]">
                      Cliente: {order.customerName}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
          <div className="flex items-center gap-2">
            <Bike className="h-4 w-4 text-[#402B42]" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold text-[#1E1620]">
              Viajes programados (próximas 72 h)
            </h3>
          </div>
          {snapshot.upcomingRides.length === 0 ? (
            <p className="mt-3 text-xs text-[#786673]">
              No hay carreras programadas pendientes. Aparecen a los
              conductores 30 minutos antes de su hora.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {snapshot.upcomingRides.map((ride) => (
                <li
                  key={ride.id}
                  className="rounded-xl bg-[#FAF7F2] px-3 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#1E1620]">
                      {ride.tripNumber} · {ride.vehicleType}
                    </span>
                    <span className="font-semibold text-[#402B42]">
                      {ride.scheduledFor
                        ? formatBoliviaDateTime(ride.scheduledFor)
                        : ""}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#786673]">
                    {ride.originAddress} → {ride.destinationAddress}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-[#786673]">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F4ECF5] text-[#402B42]">
          {icon}
        </span>
        {label}
      </div>
      <p className="mt-2 font-display text-2xl font-bold text-[#1E1620]">
        {value}
      </p>
      <p className="mt-1 text-[11px] leading-snug text-[#786673]">{hint}</p>
    </div>
  );
}
