"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bike,
  Clock3,
  ExternalLink,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { TrackingData } from "@/lib/tracking/service";

const FINAL_STATUSES = new Set(["ENTREGADO", "FINALIZADO", "CANCELADO"]);

function formatBoliviaDateTime(value: string | null | undefined): string {
  if (!value) return "";
  try {
    return new Intl.DateTimeFormat("es-BO", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "America/La_Paz",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function CompartirClient({
  token,
  initialTracking,
}: {
  token: string;
  initialTracking: TrackingData;
}) {
  const [data, setData] = useState<TrackingData>(initialTracking);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (FINAL_STATUSES.has(data.status)) return;
    let cancelled = false;
    const load = async () => {
      try {
        setRefreshing(true);
        const res = await fetch(`/api/public/compartir/${token}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled && json?.tracking) {
          setData(json.tracking as TrackingData);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("No se pudo actualizar. Reintentando…");
      } finally {
        if (!cancelled) setRefreshing(false);
      }
    };
    const interval = window.setInterval(load, 10000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [token, data.status]);

  const isRide = data.type === "MOTOTAXI";
  const isFinal = FINAL_STATUSES.has(data.status);

  return (
    <main className="min-h-screen bg-[#FAF7F2] px-4 py-6 text-[#2A1B2C]">
      <div className="mx-auto max-w-xl space-y-4">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5C22B] text-[13px] font-bold text-[#402B42]">
              TG
            </span>
            <div>
              <p className="font-display text-base font-bold leading-tight">
                Seguimiento compartido
              </p>
              <p className="text-[11px] text-[#786673]">
                TropiGO · enlace de solo lectura
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF3EC] px-2.5 py-1 text-[11px] font-semibold text-[#004D2E]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Seguro
          </span>
        </header>

        <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {isRide ? (
                <Bike className="h-5 w-5 text-[#402B42]" aria-hidden="true" />
              ) : (
                <Package className="h-5 w-5 text-[#402B42]" aria-hidden="true" />
              )}
              <div>
                <p className="font-display text-sm font-bold text-[#1E1620]">
                  {isRide ? "Viaje" : "Pedido"} {data.code}
                </p>
                <p className="text-[11px] text-[#786673]">
                  {isRide ? "Mototaxi TropiGO" : "Delivery TropiGO"}
                </p>
              </div>
            </div>
            <span
              className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                isFinal && data.status !== "CANCELADO"
                  ? "border-[#CBE3D4] bg-[#EAF3EC] text-[#004D2E]"
                  : data.status === "CANCELADO"
                    ? "border-[#F2C8C2] bg-[#FBEBE8] text-[#A22A1A]"
                    : "border-[#E4D3E6] bg-[#F2E9F3] text-[#402B42]"
              }`}
            >
              {data.statusLabel}
            </span>
          </div>

          {data.scheduledFor && (
            <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#402B42]">
              <Clock3 className="h-4 w-4" aria-hidden="true" />
              {data.status === "PROGRAMADO" ? "Programado para" : "Hora prevista"}:{" "}
              {formatBoliviaDateTime(data.scheduledFor)}
            </p>
          )}

          <div className="mt-3 space-y-2 text-xs leading-relaxed text-[#402B42]">
            {data.originAddress && (
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#7A6A75]" aria-hidden="true" />
                <span>
                  <span className="font-semibold">Origen:</span> {data.originAddress}
                </span>
              </p>
            )}
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#004D2E]" aria-hidden="true" />
              <span>
                <span className="font-semibold">Destino:</span>{" "}
                {data.destinationAddress}
              </span>
            </p>
            {data.rider && (
              <p className="rounded-xl bg-[#FAF7F2] px-3 py-2">
                <span className="font-semibold">{data.rider.name}</span> ·{" "}
                {data.rider.vehicleType} · placa {data.rider.plateNumber}
                {data.etaMinutes != null && !isFinal && (
                  <span className="block text-[11px] text-[#786673]">
                    Llegada estimada: ~{data.etaMinutes} min
                  </span>
                )}
              </p>
            )}
            {typeof data.tipAmount === "number" && data.tipAmount > 0 && (
              <p className="text-[11px] text-[#786673]">
                Propina registrada: Bs {data.tipAmount.toFixed(2)} (se paga en
                efectivo al repartidor/conductor).
              </p>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={data.mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#402B42] px-4 text-xs font-bold text-white hover:bg-[#573B59]"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Abrir mapa
            </a>
            <button
              type="button"
              onClick={async () => {
                setRefreshing(true);
                try {
                  const res = await fetch(`/api/public/compartir/${token}`, {
                    cache: "no-store",
                  });
                  if (res.ok) {
                    const json = await res.json();
                    if (json?.tracking) setData(json.tracking as TrackingData);
                  }
                } finally {
                  setRefreshing(false);
                }
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E6D9C8] bg-white px-4 text-xs font-bold text-[#402B42] hover:bg-[#FAF7F2]"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Actualizar
            </button>
          </div>
          {error && <p className="mt-2 text-[11px] text-[#A22A1A]">{error}</p>}
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white">
          <iframe
            title="Mapa de seguimiento compartido"
            src={data.embedUrl}
            className="h-64 w-full border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </section>

        {data.steps.length > 0 && (
          <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
            <p className="font-display text-sm font-bold text-[#1E1620]">
              Historial del servicio
            </p>
            <ul className="mt-3 space-y-2 border-l-2 border-[#EDE4D7] pl-3">
              {data.steps.map((step, index) => (
                <li key={`${step.status}-${step.at}-${index}`} className="text-xs">
                  <p className="font-semibold text-[#1E1620]">{step.status}</p>
                  {step.comment && (
                    <p className="text-[11.5px] leading-snug text-[#5F4B66]">
                      {step.comment}
                    </p>
                  )}
                  <p className="text-[11px] text-[#786673]">
                    {formatBoliviaDateTime(step.at)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="text-center text-[11px] leading-relaxed text-[#786673]">
          Este enlace solo muestra el estado del servicio y no permite cambios.
          Por seguridad no incluye teléfonos ni códigos PIN.{" "}
          <Link href="/pedir" className="font-semibold underline">
            Ir a TropiGO
          </Link>
        </p>
      </div>
    </main>
  );
}
