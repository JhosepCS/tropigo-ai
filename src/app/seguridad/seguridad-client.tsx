"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
} from "lucide-react";

type RiderSummary = {
  name: string;
  phone: string | null;
  plateNumber: string;
  vehicleType: string;
} | null;

type SafetyOrder = {
  id: string;
  orderNumber: string;
  status: string;
  scheduledFor: string | null;
  isGift: boolean;
  title: string;
  canAlert: boolean;
  rider: RiderSummary;
};

type SafetyRide = {
  id: string;
  tripNumber: string;
  status: string;
  scheduledFor: string | null;
  title: string;
  canAlert: boolean;
  rider: RiderSummary;
};

type SafetyContact = { id: string; name: string; phone: string };

type SafetyAlert = {
  id: string;
  category: string;
  status: string;
  message: string | null;
  createdAt: string;
  serviceCode: string | null;
};

type SafetyContext = {
  orders: SafetyOrder[];
  rides: SafetyRide[];
  contacts: SafetyContact[];
  alerts: SafetyAlert[];
};

const STATUS_LABELS: Record<string, string> = {
  PROGRAMADO: "Programado",
  RECIBIDO: "Recibido",
  EN_PREPARACION: "En preparación",
  LISTO_RECOJO: "Listo para recojo",
  ASIGNADO: "Repartidor asignado",
  EN_CAMINO: "En camino",
  ENTREGADO: "Entregado",
  CANCELADO: "Cancelado",
  SOLICITADO: "Buscando conductor",
  CONDUCTOR_ASIGNADO: "Conductor asignado",
  EN_CURSO: "En curso",
  FINALIZADO: "Finalizado",
};

const ALERT_STATUS_LABELS: Record<string, string> = {
  ABIERTA: "Abierta",
  EN_ATENCION: "En atención",
  RESUELTA: "Resuelta",
};

function formatBoliviaDateTime(value: string | null): string {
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

function getPositionQuick(): Promise<{
  latitude: number;
  longitude: number;
} | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = (value: { latitude: number; longitude: number } | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), 4000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        window.clearTimeout(timer);
        finish({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      () => {
        window.clearTimeout(timer);
        finish(null);
      },
      { enableHighAccuracy: true, timeout: 3500, maximumAge: 60000 }
    );
  });
}

export function SeguridadAppClient({
  initialContext,
  maxContacts,
  customerName,
}: {
  initialContext: SafetyContext;
  maxContacts: number;
  customerName: string;
}) {
  const [ctx, setCtx] = useState<SafetyContext>(initialContext);
  const [refreshing, setRefreshing] = useState(false);
  const [alertBusy, setAlertBusy] = useState<string | null>(null);
  const [alertError, setAlertError] = useState<string | null>(null);
  const [alertSuccess, setAlertSuccess] = useState<string | null>(null);
  const [incidentFor, setIncidentFor] = useState<string | null>(null);
  const [incidentText, setIncidentText] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactBusy, setContactBusy] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/app/safety/context", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setCtx({
          orders: data.orders || [],
          rides: data.rides || [],
          contacts: data.contacts || [],
          alerts: data.alerts || [],
        });
      }
    } catch {
      // silencioso: se reintenta al siguiente refresco manual
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(refresh, 20000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const sendAlert = async (input: {
    orderId?: string;
    rideTripId?: string;
    category: "SOS" | "INCIDENTE";
    message?: string;
    key: string;
  }) => {
    setAlertError(null);
    setAlertSuccess(null);
    setAlertBusy(input.key);
    try {
      const position = await getPositionQuick();
      const res = await fetch("/api/app/safety/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: input.orderId,
          rideTripId: input.rideTripId,
          category: input.category,
          message: input.message,
          latitude: position?.latitude,
          longitude: position?.longitude,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo enviar la alerta.");
      }
      setAlertSuccess(
        data?.message ||
          "Alerta enviada al equipo de TropiGO. Mantén la calma."
      );
      setIncidentFor(null);
      setIncidentText("");
      await refresh();
    } catch (err) {
      setAlertError(
        err instanceof Error ? err.message : "No se pudo enviar la alerta."
      );
    } finally {
      setAlertBusy(null);
    }
  };

  const triggerSos = (target: {
    orderId?: string;
    rideTripId?: string;
    label: string;
  }) => {
    const ok = window.confirm(
      `¿Enviar alerta SOS al equipo de TropiGO por ${target.label}? Tu ubicación se compartirá si está disponible. Si hay peligro inmediato llama al 110.`
    );
    if (!ok) return;
    void sendAlert({
      orderId: target.orderId,
      rideTripId: target.rideTripId,
      category: "SOS",
      key: `sos:${target.orderId || target.rideTripId}`,
    });
  };

  const addContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    setContactBusy(true);
    try {
      const res = await fetch("/api/app/safety/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: contactName.trim(), phone: contactPhone.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo guardar el contacto.");
      }
      setCtx((prev) => ({
        ...prev,
        contacts: data.contacts || prev.contacts,
      }));
      setContactName("");
      setContactPhone("");
    } catch (err) {
      setContactError(
        err instanceof Error ? err.message : "No se pudo guardar el contacto."
      );
    } finally {
      setContactBusy(false);
    }
  };

  const deleteContact = async (contactId: string) => {
    setContactError(null);
    setContactBusy(true);
    try {
      const res = await fetch(
        `/api/app/safety/contacts?id=${encodeURIComponent(contactId)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo eliminar el contacto.");
      }
      setCtx((prev) => ({
        ...prev,
        contacts: data.contacts || prev.contacts.filter((c) => c.id !== contactId),
      }));
    } catch (err) {
      setContactError(
        err instanceof Error ? err.message : "No se pudo eliminar el contacto."
      );
    } finally {
      setContactBusy(false);
    }
  };

  const isSubscribed = ctx.contacts.length > 0;
  const activeServices = ctx.orders.length + ctx.rides.length;

  return (
    <main className="min-h-screen bg-[#FAF7F2] pb-12 text-[#2A1B2C]">
      <header className="border-b border-[#EDE4D7] bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Link
              href="/pedir"
              className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#402B42] hover:bg-[#FAF7F2]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Volver
            </Link>
            <span className="font-display text-base font-bold">Seguridad</span>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E6D9C8] bg-white px-3 text-xs font-bold text-[#402B42]"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Actualizar
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-4 px-4 pt-5">
        <section className="rounded-2xl border border-[#F3D3C4] bg-[#FDF1EC] p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#9B1C1C] text-white">
              <PhoneCall className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold leading-tight">
                {customerName ? `Hola, ${customerName.split(" ")[0]}` : "Tu seguridad"}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[#7A3B2A]">
                Si estás en peligro llama primero al <strong>110</strong>. Desde
                aquí puedes avisar al equipo de TropiGO mientras tienes un
                pedido o viaje activo.
              </p>
              <a
                href="tel:110"
                className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E2A999] bg-white px-4 text-xs font-bold text-[#9B1C1C]"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                Llamar a emergencias (110)
              </a>
            </div>
          </div>
        </section>

        {alertError && (
          <p
            role="alert"
            className="rounded-xl border border-[#F2C8C2] bg-[#FBEBE8] px-4 py-3 text-xs font-semibold text-[#A22A1A]"
          >
            {alertError}
          </p>
        )}
        {alertSuccess && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] px-4 py-3 text-xs font-semibold text-[#004D2E]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {alertSuccess}
          </p>
        )}

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 font-display text-sm font-bold">
            <ShieldAlert className="h-4 w-4 text-[#402B42]" aria-hidden="true" />
            Servicios activos
          </h2>

          {activeServices === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8CEC4] bg-white px-4 py-6 text-center text-xs leading-relaxed text-[#786673]">
              No tienes pedidos ni viajes activos. Cuando pidas algo o tomes un
              mototaxi, el botón SOS aparecerá aquí automáticamente.
            </div>
          ) : (
            <ul className="space-y-3">
              {ctx.orders.map((order) => {
                const key = `order:${order.id}`;
                const busy = alertBusy === `sos:${order.id}` || alertBusy === `inc:${order.id}`;
                return (
                  <li
                    key={order.id}
                    className="rounded-2xl border border-[#EDE4D7] bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-display text-sm font-bold">
                          Pedido {order.orderNumber}
                          {order.isGift && (
                            <span className="ml-2 rounded-full bg-[#F4ECF5] px-2 py-0.5 text-[11px] font-semibold text-[#402B42]">
                              Regalo
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-[#786673]">
                          {STATUS_LABELS[order.status] || order.status}
                          {order.scheduledFor
                            ? ` · ${formatBoliviaDateTime(order.scheduledFor)}`
                            : ""}
                        </p>
                      </div>
                      <Link
                        href={`/seguimiento/${order.id}`}
                        className="inline-flex min-h-11 items-center rounded-xl border border-[#E6D9C8] px-3 text-xs font-bold text-[#402B42]"
                      >
                        Ver seguimiento
                      </Link>
                    </div>
                    <p className="mt-1 text-xs text-[#402B42]">{order.title}</p>
                    {order.rider && (
                      <p className="mt-1 text-[11.5px] text-[#786673]">
                        Repartidor: {order.rider.name} · {order.rider.vehicleType} ·{" "}
                        {order.rider.plateNumber}
                        {order.rider.phone ? (
                          <>
                            {" · "}
                            <a
                              href={`tel:${order.rider.phone}`}
                              className="font-semibold text-[#402B42] underline"
                            >
                              {order.rider.phone}
                            </a>
                          </>
                        ) : null}
                      </p>
                    )}
                    {order.canAlert && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            triggerSos({
                              orderId: order.id,
                              label: `el pedido ${order.orderNumber}`,
                            })
                          }
                          className="min-h-11 flex-1 rounded-xl bg-[#9B1C1C] px-4 text-xs font-bold text-white disabled:opacity-60"
                        >
                          {alertBusy === `sos:${order.id}` ? "Enviando SOS…" : "SOS"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setIncidentFor(incidentFor === key ? null : key)
                          }
                          className="min-h-11 flex-1 rounded-xl border border-[#E6D9C8] bg-white px-4 text-xs font-bold text-[#402B42] disabled:opacity-60"
                        >
                          Reportar incidente
                        </button>
                      </div>
                    )}
                    {incidentFor === key && (
                      <div className="mt-3 space-y-2 rounded-xl bg-[#FAF7F2] p-3">
                        <label
                          htmlFor={`incident-${order.id}`}
                          className="block text-xs font-semibold text-[#402B42]"
                        >
                          Cuéntanos brevemente qué pasa
                        </label>
                        <textarea
                          id={`incident-${order.id}`}
                          rows={2}
                          maxLength={300}
                          value={incidentText}
                          onChange={(e) => setIncidentText(e.target.value)}
                          className="w-full rounded-xl border border-[#E6D9C8] bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#402B42]"
                          placeholder="Ej: el repartidor no llega y no contesta"
                        />
                        <button
                          type="button"
                          disabled={alertBusy === `inc:${order.id}` || incidentText.trim().length < 3}
                          onClick={() =>
                            void sendAlert({
                              orderId: order.id,
                              category: "INCIDENTE",
                              message: incidentText.trim(),
                              key: `inc:${order.id}`,
                            })
                          }
                          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#402B42] px-4 text-xs font-bold text-white disabled:opacity-50"
                        >
                          {alertBusy === `inc:${order.id}` && (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          )}
                          Enviar reporte
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}

              {ctx.rides.map((ride) => {
                const key = `ride:${ride.id}`;
                const busy = alertBusy === `sos:${ride.id}` || alertBusy === `inc:${ride.id}`;
                return (
                  <li
                    key={ride.id}
                    className="rounded-2xl border border-[#EDE4D7] bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-display text-sm font-bold">
                          Viaje {ride.tripNumber}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-[#786673]">
                          {STATUS_LABELS[ride.status] || ride.status}
                          {ride.scheduledFor
                            ? ` · ${formatBoliviaDateTime(ride.scheduledFor)}`
                            : ""}
                        </p>
                      </div>
                      <Link
                        href={`/seguimiento/${ride.id}`}
                        className="inline-flex min-h-11 items-center rounded-xl border border-[#E6D9C8] px-3 text-xs font-bold text-[#402B42]"
                      >
                        Ver seguimiento
                      </Link>
                    </div>
                    <p className="mt-1 text-xs text-[#402B42]">{ride.title}</p>
                    {ride.rider && (
                      <p className="mt-1 text-[11.5px] text-[#786673]">
                        Conductor: {ride.rider.name} · {ride.rider.vehicleType} ·{" "}
                        {ride.rider.plateNumber}
                        {ride.rider.phone ? (
                          <>
                            {" · "}
                            <a
                              href={`tel:${ride.rider.phone}`}
                              className="font-semibold text-[#402B42] underline"
                            >
                              {ride.rider.phone}
                            </a>
                          </>
                        ) : null}
                      </p>
                    )}
                    {ride.canAlert && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            triggerSos({
                              rideTripId: ride.id,
                              label: `el viaje ${ride.tripNumber}`,
                            })
                          }
                          className="min-h-11 flex-1 rounded-xl bg-[#9B1C1C] px-4 text-xs font-bold text-white disabled:opacity-60"
                        >
                          {alertBusy === `sos:${ride.id}` ? "Enviando SOS…" : "SOS"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setIncidentFor(incidentFor === key ? null : key)
                          }
                          className="min-h-11 flex-1 rounded-xl border border-[#E6D9C8] bg-white px-4 text-xs font-bold text-[#402B42] disabled:opacity-60"
                        >
                          Reportar incidente
                        </button>
                      </div>
                    )}
                    {incidentFor === key && (
                      <div className="mt-3 space-y-2 rounded-xl bg-[#FAF7F2] p-3">
                        <label
                          htmlFor={`incident-${ride.id}`}
                          className="block text-xs font-semibold text-[#402B42]"
                        >
                          Cuéntanos brevemente qué pasa
                        </label>
                        <textarea
                          id={`incident-${ride.id}`}
                          rows={2}
                          maxLength={300}
                          value={incidentText}
                          onChange={(e) => setIncidentText(e.target.value)}
                          className="w-full rounded-xl border border-[#E6D9C8] bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#402B42]"
                          placeholder="Ej: el conductor toma otro camino"
                        />
                        <button
                          type="button"
                          disabled={alertBusy === `inc:${ride.id}` || incidentText.trim().length < 3}
                          onClick={() =>
                            void sendAlert({
                              rideTripId: ride.id,
                              category: "INCIDENTE",
                              message: incidentText.trim(),
                              key: `inc:${ride.id}`,
                            })
                          }
                          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#402B42] px-4 text-xs font-bold text-white disabled:opacity-50"
                        >
                          {alertBusy === `inc:${ride.id}` && (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          )}
                          Enviar reporte
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-sm font-bold">
              <UserPlus className="h-4 w-4 text-[#402B42]" aria-hidden="true" />
              Contactos de confianza
            </h2>
            <span className="rounded-full bg-[#FAF7F2] px-2 py-0.5 text-[11px] font-semibold text-[#786673]">
              {ctx.contacts.length}/{maxContacts}
            </span>
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-[#786673]">
            Guarda hasta {maxContacts} números de personas de confianza. Úsalos
            para compartir tu seguimiento en vivo cuando viajes o esperes un
            pedido.
          </p>

          {ctx.contacts.length > 0 && (
            <ul className="mt-3 space-y-2">
              {ctx.contacts.map((contact) => (
                <li
                  key={contact.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF7F2] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#1E1620]">
                      {contact.name}
                    </p>
                    <p className="text-[11.5px] text-[#786673]">{contact.phone}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <a
                      href={`tel:${contact.phone}`}
                      aria-label={`Llamar a ${contact.name}`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E6D9C8] bg-white text-[#402B42]"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      disabled={contactBusy}
                      onClick={() => void deleteContact(contact.id)}
                      aria-label={`Eliminar a ${contact.name}`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#F2C8C2] bg-white text-[#A22A1A] disabled:opacity-60"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {ctx.contacts.length < maxContacts && (
            <form onSubmit={addContact} className="mt-3 space-y-2">
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="contact-name"
                    className="mb-1 block text-[11px] font-semibold text-[#402B42]"
                  >
                    Nombre
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Ej: Mamá"
                    className="min-h-11 w-full rounded-xl border border-[#E6D9C8] bg-white px-3 text-xs focus:outline-none focus:ring-2 focus:ring-[#402B42]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="contact-phone"
                    className="mb-1 block text-[11px] font-semibold text-[#402B42]"
                  >
                    WhatsApp o celular
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    required
                    inputMode="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="71234567"
                    className="min-h-11 w-full rounded-xl border border-[#E6D9C8] bg-white px-3 text-xs focus:outline-none focus:ring-2 focus:ring-[#402B42]"
                  />
                </div>
              </div>
              {contactError && (
                <p role="alert" className="text-[11.5px] font-semibold text-[#A22A1A]">
                  {contactError}
                </p>
              )}
              <button
                type="submit"
                disabled={contactBusy}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#402B42] px-4 text-xs font-bold text-white disabled:opacity-60"
              >
                {contactBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="h-4 w-4" aria-hidden="true" />
                )}
                Agregar contacto
              </button>
            </form>
          )}
          {!isSubscribed && (
            <p className="mt-2 text-[11px] text-[#786673]">
              Aún no tienes contactos guardados.
            </p>
          )}
        </section>

        {ctx.alerts.length > 0 && (
          <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
            <h2 className="flex items-center gap-2 font-display text-sm font-bold">
              <CalendarClock className="h-4 w-4 text-[#402B42]" aria-hidden="true" />
              Tus alertas recientes
            </h2>
            <ul className="mt-3 space-y-2">
              {ctx.alerts.map((alert) => (
                <li
                  key={alert.id}
                  className="rounded-xl bg-[#FAF7F2] px-3 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        alert.category === "SOS"
                          ? "bg-[#FBE4DF] text-[#9B1C1C]"
                          : "bg-[#FDF2CC] text-[#7A5200]"
                      }`}
                    >
                      {alert.category === "SOS" ? "SOS" : "Incidente"}
                    </span>
                    <span className="text-[11px] font-semibold text-[#786673]">
                      {ALERT_STATUS_LABELS[alert.status] || alert.status} ·{" "}
                      {formatBoliviaDateTime(alert.createdAt)}
                    </span>
                  </div>
                  {alert.serviceCode && (
                    <p className="mt-1 text-[11px] text-[#786673]">
                      Servicio: {alert.serviceCode}
                    </p>
                  )}
                  {alert.message && (
                    <p className="mt-1 text-[11.5px] text-[#402B42]">{alert.message}</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="flex items-start gap-2 rounded-2xl border border-[#CBE3D4] bg-[#EAF3EC] px-4 py-3 text-[11.5px] leading-relaxed text-[#004D2E]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          TropiGO nunca te pedirá contraseñas ni códigos por WhatsApp. Tus PIN de
          entrega y abordaje son solo para el repartidor o conductor al momento
          de encontrarte.
        </p>

        <div className="flex justify-center">
          <Link
            href="/pedir"
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E6D9C8] bg-white px-4 text-xs font-bold text-[#402B42]"
          >
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Volver a pedir
          </Link>
        </div>
      </div>
    </main>
  );
}
