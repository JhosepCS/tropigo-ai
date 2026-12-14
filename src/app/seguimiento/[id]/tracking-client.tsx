"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bike,
  Clock,
  ExternalLink,
  Package,
  Phone,
  RefreshCw,
  Share2,
  ShieldCheck,
  Store,
} from "lucide-react";
import type { TrackingData } from "@/lib/tracking/service";
import { IvirgarzamaInteractiveMap } from "@/components/map/ivirgarzama-map";

const FINAL_STATUSES = new Set(["ENTREGADO", "FINALIZADO", "CANCELADO"]);

const WAITING_TIPS = [
  "Tu pedido se prepara con cuidado en el local. 🌴",
  "La moto avanza en el mapa cada vez que el repartidor comparte su GPS. 🛵",
  "Puedes compartir este seguimiento con quien te espera. 📲",
  "Mientras esperas, revisa tus sellos de fidelidad en Premios. 🎁",
  "Si necesitas ayuda, escríbenos por WhatsApp desde esta pantalla. 💬",
];

const RIDE_TIPS = [
  "El mapa te muestra dónde está tu conductor en tiempo real. 🛵",
  "El vehículo avanza cada vez que comparte su GPS. 📍",
  "Comparte este seguimiento con quien te espera en el destino. 📲",
  "Mientras esperas, revisa tus premios y sellos en la app. 🎁",
  "Si necesitas ayuda, escríbenos por WhatsApp desde esta pantalla. 💬",
];

function statusProgress(status: string): number {
  switch (status) {
    case "RECIBIDO":
    case "PENDIENTE":
      return 12;
    case "EN_PREPARACION":
      return 28;
    case "LISTO_RECOJO":
      return 45;
    case "ASIGNADO":
      return 60;
    case "EN_CAMINO":
    case "EN_CURSO":
      return 78;
    case "ENTREGADO":
    case "FINALIZADO":
      return 100;
    default:
      return 8;
  }
}

function formatDateTime(value: string | null): string {
  if (!value) return "sin datos";
  try {
    return new Date(value).toLocaleString("es-BO", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "America/La_Paz",
    });
  } catch {
    return value;
  }
}

function statusTone(status: string): string {
  if (status === "ENTREGADO" || status === "FINALIZADO") {
    return "border-[#CBE3D4] bg-[#EAF3EC] text-[#004D2E]";
  }
  if (status === "CANCELADO") {
    return "border-[#F2C8C2] bg-[#FBEBE8] text-[#A22A1A]";
  }
  if (status === "EN_CAMINO" || status === "EN_CURSO") {
    return "border-[#F3E2A8] bg-[#FDF2CC] text-[#7A5200]";
  }
  return "border-[#E4D3E6] bg-[#F2E9F3] text-[#402B42]";
}

export function TrackingClient({ initialData }: { initialData: TrackingData }) {
  const [data, setData] = useState<TrackingData>(initialData);
  const [refreshing, setRefreshing] = useState(false);
  // Empieza vacío para que el HTML del servidor y la hidratación coincidan;
  // la hora real se muestra recién cuando el navegador ya está montado.
  const [lastFetch, setLastFetch] = useState<Date | null>(null);
  const [tipIndex, setTipIndex] = useState(0);

  const isRide = data.type === "MOTOTAXI";
  const tips = useMemo(() => (isRide ? RIDE_TIPS : WAITING_TIPS), [isRide]);

  useEffect(() => {
    setLastFetch(new Date());
  }, []);

  useEffect(() => {
    if (FINAL_STATUSES.has(data.status)) return;
    const interval = window.setInterval(() => {
      setTipIndex((current) => (current + 1) % tips.length);
    }, 7000);
    return () => window.clearInterval(interval);
  }, [data.status, tips.length]);

  useEffect(() => {
    if (FINAL_STATUSES.has(data.status)) return;

    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/public/tracking/${initialData.id}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const next = (await res.json()) as TrackingData;
        if (!cancelled) {
          setData(next);
          setLastFetch(new Date());
        }
      } catch {
        // Se reintenta en el siguiente ciclo.
      }
    };

    const interval = window.setInterval(load, 10_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [data.status, initialData.id]);

  const manualRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/public/tracking/${initialData.id}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setData((await res.json()) as TrackingData);
        setLastFetch(new Date());
      }
    } finally {
      setRefreshing(false);
    }
  };

  const [shareUrl, setShareUrl] = useState("");

  useEffect(() => {
    setShareUrl(window.location.href);
  }, []);

  const shareText = useMemo(
    () =>
      `Sigue mi ${data.type === "MOTOTAXI" ? "carrera" : "pedido"} ${data.code} en TropiGO: ${shareUrl}`,
    [data.code, data.type, shareUrl]
  );

  const whatsappShare = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  return (
    <div className="min-h-screen bg-[#FAF7F2] px-4 py-5 sm:py-8">
      <div className="mx-auto max-w-2xl space-y-4">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              href="/"
              className="text-[11px] font-bold uppercase tracking-wide text-[#004D2E]"
            >
              TropiGO Ivirgarzama
            </Link>
            <h1 className="mt-1 text-[22px] font-bold leading-tight text-[#2A1B2C]">
              Seguimiento en vivo
            </h1>
            <p className="mt-0.5 text-[12px] leading-snug text-[#7A6A75]">
              Se actualiza cada 10 segundos mientras{" "}
              {isRide ? "el conductor" : "el repartidor"} comparte su GPS.
            </p>
          </div>
          <button
            onClick={manualRefresh}
            aria-label="Actualizar seguimiento"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#EDE4D7] bg-white text-[#402B42]"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </header>

        <section className="overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white">
          <div className="flex items-center justify-between gap-3 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF3EC] text-[#004D2E]">
                {data.type === "MOTOTAXI" ? (
                  <Bike className="h-5 w-5" />
                ) : (
                  <Package className="h-5 w-5" />
                )}
              </span>
              <div className="min-w-0">
                <p className="truncate font-mono text-[14px] font-bold text-[#2A1B2C]">
                  {data.code}
                </p>
                <p className="text-[11.5px] text-[#7A6A75]">
                  {data.type === "MOTOTAXI" ? "Mototaxi" : "Delivery"} ·{" "}
                  {data.totalAmount.toFixed(2)} Bs.
                </p>
              </div>
            </div>
            <span
              className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[11px] font-bold ${statusTone(
                data.status
              )}`}
            >
              {data.statusLabel}
            </span>
          </div>

          <div className="border-y border-[#EDE4D7] bg-[#FAF7F2] px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2 text-[12.5px] font-bold leading-snug text-[#2A1B2C]">
                <span className="relative flex h-2 w-2 shrink-0">
                  {!FINAL_STATUSES.has(data.status) && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#C84B09] opacity-60" />
                  )}
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      FINAL_STATUSES.has(data.status) ? "bg-[#004D2E]" : "bg-[#C84B09]"
                    }`}
                  />
                </span>
                <span className="truncate">
                  {FINAL_STATUSES.has(data.status)
                    ? data.statusLabel
                    : isRide
                    ? data.status === "EN_CURSO"
                      ? "Viaje en curso · rumbo al destino"
                      : data.status === "CONDUCTOR_ASIGNADO"
                      ? "Tu conductor va en camino"
                      : "Buscando un conductor cerca de ti"
                    : data.status === "EN_CAMINO"
                    ? "Tu repartidor va en camino"
                    : "Tu pedido está en preparación"}
                </span>
              </span>
              {data.etaMinutes != null &&
                data.etaMinutes >= 0 &&
                !FINAL_STATUSES.has(data.status) && (
                  <span className="shrink-0 rounded-full bg-[#004D2E] px-2.5 py-1 text-[11px] font-bold text-white">
                    ~{data.etaMinutes} min
                  </span>
                )}
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#EDE4D7]">
              <div
                className={`h-full rounded-full transition-all duration-1000 ${
                  FINAL_STATUSES.has(data.status) ? "bg-[#004D2E]" : "bg-[#C84B09]"
                }`}
                style={{ width: `${statusProgress(data.status)}%` }}
              />
            </div>
            {!FINAL_STATUSES.has(data.status) && (
              <p className="mt-1.5 text-[11.5px] leading-snug text-[#7A6A75]">
                {tips[tipIndex]}
              </p>
            )}
          </div>

          <div className="p-2">
            <div className="overflow-hidden rounded-xl">
              <IvirgarzamaInteractiveMap
                mode="tracking"
                heightClass="h-[280px] sm:h-[340px]"
                origin={
                  data.originLat != null && data.originLng != null
                    ? {
                        lat: data.originLat,
                        lng: data.originLng,
                        label: data.originAddress || "Punto de salida",
                      }
                    : null
                }
                destination={
                  data.destinationLat != null && data.destinationLng != null
                    ? {
                        lat: data.destinationLat,
                        lng: data.destinationLng,
                        label: data.destinationAddress,
                      }
                    : null
                }
                riderLocation={
                  data.rider?.latitude != null && data.rider?.longitude != null
                    ? {
                        lat: data.rider.latitude,
                        lng: data.rider.longitude,
                        label: `${data.rider.name} (${data.rider.vehicleType})`,
                      }
                    : null
                }
                riderVehicleType={data.rider?.vehicleType ?? null}
              />
            </div>
            {data.rider &&
              (data.rider.latitude == null || data.rider.longitude == null) &&
              !FINAL_STATUSES.has(data.status) && (
                <p className="mt-2 flex items-start gap-2 rounded-xl bg-[#FDF2CC] px-3 py-2 text-[11px] font-semibold leading-snug text-[#7A5200]">
                  <Bike className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {isRide
                    ? "Ya hay un conductor asignado. El vehículo aparecerá en el mapa en cuanto active su GPS."
                    : "Ya hay un repartidor asignado. La moto aparecerá en el mapa en cuanto active su GPS."}
                </p>
              )}
          </div>

          {data.rider && (
            <div className="flex items-center gap-3 border-t border-[#EDE4D7] px-4 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F2E9F3] text-[14px] font-bold text-[#402B42]">
                {data.rider.name.trim().charAt(0).toUpperCase() || "T"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-bold text-[#2A1B2C]">
                  {data.rider.name}
                </p>
                <p className="text-[11.5px] text-[#7A6A75]">
                  {data.rider.vehicleType} · Placa {data.rider.plateNumber}
                </p>
                <p className="text-[10.5px] text-[#7A6A75]">
                  {data.rider.latitude != null && data.rider.longitude != null
                    ? `Última ubicación: ${formatDateTime(
                        data.rider.locationUpdatedAt
                      )}`
                    : "GPS pendiente"}
                </p>
              </div>
              {data.rider.phone && (
                <a
                  href={`tel:${data.rider.phone}`}
                  aria-label={`Llamar a ${data.rider.name}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#004D2E] text-white"
                >
                  <Phone className="h-4 w-4" />
                </a>
              )}
            </div>
          )}
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
            <p className="text-[10.5px] font-bold uppercase tracking-wide text-[#7A6A75]">
              Destino
            </p>
            <p className="mt-1.5 text-[13.5px] font-semibold leading-snug text-[#2A1B2C]">
              {data.destinationAddress}
            </p>
            {data.originAddress && (
              <p className="mt-1.5 flex items-start gap-1.5 text-[11.5px] leading-snug text-[#7A6A75]">
                <Store className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Origen: {data.originAddress}
              </p>
            )}
            <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#7A6A75]">
              <Clock className="h-3.5 w-3.5" />
              Actualizado: {formatDateTime(data.updatedAt)}
            </p>
          </div>

          <div className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
            <p className="text-[10.5px] font-bold uppercase tracking-wide text-[#7A6A75]">
              Acciones
            </p>
            <div className="mt-2 space-y-2">
              <a
                href={data.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-3 text-[12px] font-bold text-white"
              >
                <ExternalLink className="h-4 w-4" />
                Abrir en Google Maps
              </a>
              <a
                href={whatsappShare}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#EDE4D7] bg-white px-3 text-[12px] font-bold text-[#402B42]"
              >
                <Share2 className="h-4 w-4" />
                Compartir por WhatsApp
              </a>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10.5px] font-bold uppercase tracking-wide text-[#7A6A75]">
              Historial del servicio
            </p>
            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#004D2E]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Datos protegidos
            </span>
          </div>
          <div className="mt-3 space-y-2.5">
            {data.steps.length === 0 ? (
              <p className="text-[12px] text-[#7A6A75]">
                Sin movimientos registrados aún.
              </p>
            ) : (
              data.steps.map((step, index) => (
                <div
                  key={`${step.at}-${index}`}
                  className="flex items-start gap-2.5"
                >
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#004D2E]" />
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-[#2A1B2C]">
                      {step.status}
                    </p>
                    {step.comment && (
                      <p className="text-[11px] leading-snug text-[#7A6A75]">
                        {step.comment}
                      </p>
                    )}
                    <p className="text-[10.5px] text-[#7A6A75]">
                      {formatDateTime(step.at)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <p className="pb-6 text-center text-[10.5px] text-[#7A6A75]">
          {lastFetch
            ? `Última actualización: ${lastFetch.toLocaleTimeString(
                "es-BO"
              )} · TropiGO Ivirgarzama, Trópico de Cochabamba`
            : "TropiGO Ivirgarzama, Trópico de Cochabamba"}
        </p>
      </div>
    </div>
  );
}
