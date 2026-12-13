"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bike,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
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
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
  if (status === "CANCELADO") {
    return "bg-red-100 text-red-800 border-red-200";
  }
  if (status === "EN_CAMINO" || status === "EN_CURSO") {
    return "bg-amber-100 text-amber-800 border-amber-200";
  }
  return "bg-sky-100 text-sky-800 border-sky-200";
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
    <div className="min-h-screen bg-[#FDF6EC] px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="flex items-start justify-between gap-3">
          <div>
            <Link
              href="/"
              className="text-[11px] font-bold uppercase tracking-wider text-emerald-700"
            >
              TropiGO Ivirgarzama
            </Link>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#1E1620]">
              Seguimiento en vivo
            </h1>
            <p className="text-xs text-[#786673]">
              El mapa se actualiza cada 10 segundos mientras{" "}
              {isRide ? "el conductor" : "el repartidor"} comparte su GPS.
            </p>
          </div>
          <button
            onClick={manualRefresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6D9C8] bg-white px-3 py-2 text-[11px] font-bold text-[#52434E] hover:bg-[#FDF6EC]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Actualizar
          </button>
        </header>

        <section className="overflow-hidden rounded-3xl border border-[#E6D9C8] bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-[#E6D9C8] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                {data.type === "MOTOTAXI" ? (
                  <Bike className="h-5 w-5" />
                ) : (
                  <Package className="h-5 w-5" />
                )}
              </div>
              <div>
                <p className="font-mono text-sm font-black text-[#1E1620]">{data.code}</p>
                <p className="text-[11px] text-[#786673]">
                  {data.type === "MOTOTAXI" ? "Mototaxi" : "Delivery"} ·{" "}
                  {data.totalAmount.toFixed(2)} Bs.
                </p>
              </div>
            </div>
            <span
              className={`inline-flex w-fit items-center rounded-full border px-3 py-1 text-[11px] font-black ${statusTone(
                data.status
              )}`}
            >
              {data.statusLabel}
            </span>
          </div>

          <div className="border-b border-[#E6D9C8] bg-[#FFF8E1] px-4 py-3">
            <div className="flex items-center justify-between gap-2 text-[11px] font-black text-[#1E1620]">
              <span className="inline-flex items-center gap-1.5">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#C84B09] opacity-70" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#C84B09]" />
                </span>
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
              {data.etaMinutes != null && data.etaMinutes >= 0 && !FINAL_STATUSES.has(data.status) && (
                <span className="shrink-0 rounded-full bg-[#C84B09] px-2.5 py-0.5 text-[10px] text-white">
                  ~{data.etaMinutes} min
                </span>
              )}
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#F1E2B8]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F5C22B] to-[#C84B09] transition-all duration-1000"
                style={{ width: `${statusProgress(data.status)}%` }}
              />
            </div>
            {!FINAL_STATUSES.has(data.status) && (
              <p className="mt-1.5 text-[10px] font-semibold text-[#8A6A1F]">
                {tips[tipIndex]}
              </p>
            )}
          </div>

          <div className="p-3">
            <IvirgarzamaInteractiveMap
              mode="tracking"
              heightClass="h-[300px] sm:h-[360px]"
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
            {data.rider &&
              (data.rider.latitude == null || data.rider.longitude == null) &&
              !FINAL_STATUSES.has(data.status) && (
                <p className="mt-2 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[10px] font-semibold leading-snug text-amber-800">
                  <Bike className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {isRide
                    ? "Ya hay un conductor asignado. El vehículo aparecerá en el mapa en cuanto active su GPS en el panel de conductor."
                    : "Ya hay un repartidor asignado. La moto aparecerá en el mapa en cuanto active su GPS en el panel de repartidor."}
                </p>
              )}
          </div>

          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
            <a
              href={data.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E1620] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#2A1A2C]"
            >
              <ExternalLink className="h-4 w-4" />
              Abrir en Google Maps
            </a>
            <a
              href={whatsappShare}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <Share2 className="h-4 w-4" />
              Compartir por WhatsApp
            </a>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-3xl border border-[#E6D9C8] bg-white p-4 shadow-sm">
            <p className="text-[10px] font-black uppercase tracking-wider text-[#786673]">
              Repartidor / Conductor
            </p>
            {data.rider ? (
              <div className="mt-2 space-y-1.5">
                <p className="text-sm font-black text-[#1E1620]">{data.rider.name}</p>
                <p className="text-[11px] text-[#786673]">
                  {data.rider.vehicleType} · Placa {data.rider.plateNumber}
                </p>
                {data.rider.phone && (
                  <a
                    href={`tel:${data.rider.phone}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    Llamar
                  </a>
                )}
                <p className="text-[10px] text-[#786673]">
                  {data.rider.latitude != null && data.rider.longitude != null
                    ? `Última ubicación: ${formatDateTime(
                        data.rider.locationUpdatedAt
                      )}`
                    : "GPS pendiente: el repartidor aún no comparte su ubicación."}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-xs text-[#786673]">
                Todavía no hay un repartidor asignado. Te avisaremos por WhatsApp.
              </p>
            )}
          </div>

          <div className="rounded-3xl border border-[#E6D9C8] bg-white p-4 shadow-sm">
            <p className="text-[10px] font-black uppercase tracking-wider text-[#786673]">
              Destino
            </p>
            <div className="mt-2 flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <p className="text-xs font-bold text-[#1E1620]">
                  {data.destinationAddress}
                </p>
                {data.originAddress && (
                  <p className="mt-1 flex items-center gap-1 text-[10px] text-[#786673]">
                    <Store className="h-3 w-3" />
                    Origen: {data.originAddress}
                  </p>
                )}
                <p className="mt-1 flex items-center gap-1 text-[10px] text-[#786673]">
                  <Clock className="h-3 w-3" />
                  Actualizado: {formatDateTime(data.updatedAt)}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-[#E6D9C8] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-black uppercase tracking-wider text-[#786673]">
              Historial del servicio
            </p>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Datos protegidos
            </span>
          </div>
          <div className="mt-3 space-y-2">
            {data.steps.length === 0 ? (
              <p className="text-xs text-[#786673]">Sin movimientos registrados aún.</p>
            ) : (
              data.steps.map((step, index) => (
                <div
                  key={`${step.at}-${index}`}
                  className="flex items-start gap-2 rounded-xl bg-[#FDF6EC] px-3 py-2"
                >
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                  <div>
                    <p className="text-[11px] font-bold text-[#52434E]">{step.status}</p>
                    {step.comment && (
                      <p className="text-[10px] text-[#786673]">{step.comment}</p>
                    )}
                    <p className="text-[9px] text-[#786673]">{formatDateTime(step.at)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <p className="pb-6 text-center text-[10px] text-[#786673]">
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
