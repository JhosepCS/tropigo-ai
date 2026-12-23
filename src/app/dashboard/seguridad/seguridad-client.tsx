"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MapPin, Phone, ShieldAlert } from "lucide-react";

export interface CrmSafetyAlert {
  id: string;
  category: string;
  status: string;
  message: string | null;
  latitude: number | null;
  longitude: number | null;
  resolutionNote: string | null;
  createdAt: string;
  attendedAt: string | null;
  attendedByName: string | null;
  customerName: string;
  customerPhone: string | null;
  serviceLabel: string | null;
  serviceHref: string | null;
  serviceStatus: string | null;
  riderName: string | null;
  riderPhone: string | null;
}

const CATEGORY_META: Record<string, { label: string; tone: string }> = {
  SOS: {
    label: "SOS",
    tone: "border-[#F3C4BC] bg-[#FBE4DF] text-[#9B1C1C]",
  },
  INCIDENTE: {
    label: "Incidente",
    tone: "border-[#F3E2A8] bg-[#FDF2CC] text-[#7A5200]",
  },
};

const STATUS_META: Record<string, { label: string; tone: string }> = {
  ABIERTA: {
    label: "Abierta",
    tone: "border-[#F3C4BC] bg-[#FBE4DF] text-[#9B1C1C]",
  },
  EN_ATENCION: {
    label: "En atención",
    tone: "border-[#F3E2A8] bg-[#FDF2CC] text-[#7A5200]",
  },
  RESUELTA: {
    label: "Resuelta",
    tone: "border-[#BFDCC8] bg-[#EAF3EC] text-[#004D2E]",
  },
};

function formatDateTime(value: string) {
  try {
    return new Intl.DateTimeFormat("es-BO", {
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

export function SeguridadClient({
  alerts,
  mode,
}: {
  alerts: CrmSafetyAlert[];
  mode: "open" | "resolved";
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const updateAlert = async (
    alertId: string,
    status: "EN_ATENCION" | "RESUELTA"
  ) => {
    setError(null);
    setBusyId(alertId);
    try {
      const res = await fetch(`/api/crm/safety/alerts/${alertId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          note: notes[alertId]?.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo actualizar la alerta.");
      }
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo actualizar la alerta."
      );
    } finally {
      setBusyId(null);
    }
  };

  if (alerts.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-[#D8CEC4] bg-white px-5 py-8 text-center text-xs text-[#786673]">
        {mode === "open"
          ? "No hay alertas de seguridad abiertas. Esta pantalla se actualiza cada 15 segundos."
          : "Todavía no hay alertas resueltas recientes."}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <p className="rounded-xl border border-[#F3C4BC] bg-[#FBE4DF] px-4 py-2.5 text-xs font-semibold text-[#9B1C1C]">
          {error}
        </p>
      )}
      <ul className="space-y-3">
        {alerts.map((alert) => {
          const category = CATEGORY_META[alert.category] || {
            label: alert.category,
            tone: "border-[#EDE4D7] bg-[#FAF7F2] text-[#402B42]",
          };
          const status = STATUS_META[alert.status] || {
            label: alert.status,
            tone: "border-[#EDE4D7] bg-[#FAF7F2] text-[#402B42]",
          };
          const busy = busyId === alert.id;
          return (
            <li
              key={alert.id}
              className="rounded-2xl border border-[#EDE4D7] bg-white p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldAlert
                    className="h-4 w-4 text-[#9B1C1C]"
                    aria-hidden="true"
                  />
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${category.tone}`}
                  >
                    {category.label}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${status.tone}`}
                  >
                    {status.label}
                  </span>
                  {alert.serviceLabel && (
                    <span className="rounded-full bg-[#FAF7F2] px-2 py-0.5 text-[11px] font-semibold text-[#5F4B66]">
                      {alert.serviceLabel}
                      {alert.serviceStatus ? ` · ${alert.serviceStatus}` : ""}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-semibold text-[#786673]">
                  {formatDateTime(alert.createdAt)}
                </span>
              </div>

              {alert.message && (
                <p className="mt-2 rounded-xl bg-[#FAF7F2] px-3 py-2 text-xs leading-relaxed text-[#402B42]">
                  {alert.message}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[#786673]">
                <span>
                  <span className="font-semibold text-[#402B42]">Cliente:</span>{" "}
                  {alert.customerName}
                </span>
                {alert.customerPhone && (
                  <a
                    href={`tel:${alert.customerPhone}`}
                    className="inline-flex min-h-8 items-center gap-1 font-semibold text-[#402B42] underline-offset-2 hover:underline"
                  >
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    {alert.customerPhone}
                  </a>
                )}
                {alert.riderName && (
                  <span>
                    <span className="font-semibold text-[#402B42]">
                      Repartidor/conductor:
                    </span>{" "}
                    {alert.riderName}
                    {alert.riderPhone ? ` · ${alert.riderPhone}` : ""}
                  </span>
                )}
                {alert.serviceHref && (
                  <a
                    href={alert.serviceHref}
                    className="inline-flex min-h-8 items-center gap-1 font-semibold text-[#402B42] underline-offset-2 hover:underline"
                  >
                    Ver servicio
                  </a>
                )}
                {alert.latitude != null && alert.longitude != null && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${alert.latitude},${alert.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-8 items-center gap-1 font-semibold text-[#402B42] underline-offset-2 hover:underline"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    Ver ubicación
                  </a>
                )}
              </div>

              {alert.status === "RESUELTA" ? (
                <div className="mt-3 text-[11.5px] text-[#786673]">
                  {alert.attendedByName && (
                    <span>
                      Atendida por{" "}
                      <span className="font-semibold text-[#402B42]">
                        {alert.attendedByName}
                      </span>
                      {alert.attendedAt
                        ? ` · ${formatDateTime(alert.attendedAt)}`
                        : ""}
                    </span>
                  )}
                  {alert.resolutionNote && (
                    <p className="mt-1 text-[#402B42]">{alert.resolutionNote}</p>
                  )}
                </div>
              ) : (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={notes[alert.id] || ""}
                    onChange={(e) =>
                      setNotes((prev) => ({
                        ...prev,
                        [alert.id]: e.target.value,
                      }))
                    }
                    maxLength={500}
                    placeholder="Nota de atención (opcional, obligatoria al resolver si hubo llamada o solución)"
                    className="min-h-11 flex-1 rounded-xl border border-[#E6D9C8] bg-white px-3 text-xs text-[#1E1620] focus:outline-none focus:ring-2 focus:ring-[#402B42]"
                  />
                  {alert.status === "ABIERTA" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateAlert(alert.id, "EN_ATENCION")}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#E6D9C8] bg-white px-4 text-xs font-bold text-[#402B42] hover:bg-[#FAF7F2] disabled:opacity-60"
                    >
                      {busy && (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                      )}
                      Tomar caso
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateAlert(alert.id, "RESUELTA")}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-xs font-bold text-white hover:bg-[#003d24] disabled:opacity-60"
                  >
                    {busy && (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                    )}
                    Marcar resuelta
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
