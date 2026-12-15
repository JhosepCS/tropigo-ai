"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bike,
  CheckCircle2,
  ChefHat,
  Clock3,
  Loader2,
  MapPin,
  Package,
  Phone,
  Store,
  XCircle,
} from "lucide-react";
import { MerchantProfileCard } from "@/components/accounts/merchant-profile-card";

function playKitchenAlert(count: number) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      const start = ctx.currentTime;
      [0, 0.24, 0.48].forEach((offset, index) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = index === 2 ? 1046 : 880;
        gain.gain.setValueAtTime(0.0001, start + offset);
        gain.gain.exponentialRampToValueAtTime(0.22, start + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.18);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start + offset);
        osc.stop(start + offset + 0.2);
      });
      window.setTimeout(() => ctx.close().catch(() => {}), 1200);
    }
  } catch {
    // El navegador puede bloquear el audio hasta que el usuario toque la pantalla.
  }

  if (typeof navigator !== "undefined" && navigator.vibrate) {
    navigator.vibrate([180, 80, 180]);
  }

  if (count > 0) {
    const original = document.title;
    document.title = `🔔 ${count} pedido(s) nuevo(s) · TropiGO`;
    window.setTimeout(() => {
      document.title = original;
    }, 6000);
  }
}

type MerchantOrder = {
  id: string;
  orderNumber: string;
  status: string;
  createdAt: string;
  totalAmount: number;
  deliveryFee: number;
  paymentMethod: string;
  deliveryAddressText: string;
  referencePoint: string | null;
  customerNotes: string | null;
  customerName: string;
  customerPhone: string | null;
  riderName: string | null;
  items: {
    name: string;
    quantity: number;
    variantName: string | null;
    subtotal: number;
    specialInstructions: string | null;
  }[];
};

const money = (value: number) => `${Number(value || 0).toFixed(2)} Bs.`;

const PAYMENT_LABELS: Record<string, string> = {
  EFECTIVO: "Efectivo al entregar",
  QR_BANCO: "QR bancario",
  TIGO_MONEY: "Tigo Money",
  TRANSFERENCIA: "Transferencia",
  QR_SIMPLE: "QR Simple",
  YAPE: "Yape",
  ZAS: "ZAS",
  ALTOKE: "Altoke",
};

const STATUS_LABEL: Record<string, string> = {
  RECIBIDO: "Nuevo",
  EN_PREPARACION: "En cocina",
  LISTO_RECOJO: "Listo para recojo",
  ASIGNADO: "Repartidor asignado",
  EN_CAMINO: "En camino al cliente",
};

// La cocina atiende primero lo nuevo y luego lo que ya está al fuego.
const STATUS_ORDER: Record<string, number> = {
  RECIBIDO: 0,
  EN_PREPARACION: 1,
  LISTO_RECOJO: 2,
  ASIGNADO: 3,
  EN_CAMINO: 4,
};

function waitingLabel(createdAt: string, now: number | null): string {
  if (!now) return "";
  const minutes = Math.max(
    0,
    Math.floor((now - new Date(createdAt).getTime()) / 60_000)
  );
  if (minutes < 1) return "recién";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h ${minutes % 60} min`;
  const days = Math.floor(hours / 24);
  return `hace ${days} d`;
}

export function MerchantAccessClient({
  token,
  merchant,
  initialOrders,
}: {
  token: string;
  merchant: {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    isOpen: boolean;
    cityName: string;
  };
  initialOrders: MerchantOrder[];
}) {
  const [orders, setOrders] = useState<MerchantOrder[]>(initialOrders);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  // La hora se calcula solo en el navegador para no romper la hidratación.
  const [now, setNow] = useState<number | null>(null);
  const knownNewRef = useRef<Set<string>>(
    new Set(initialOrders.filter((order) => order.status === "RECIBIDO").map((order) => order.id))
  );

  // Sincronizar cambios que llegan desde el servidor.
  useEffect(() => {
    setOrders(initialOrders);
    initialOrders
      .filter((order) => order.status === "RECIBIDO")
      .forEach((order) => knownNewRef.current.add(order.id));
  }, [initialOrders]);

  // Cocina en vivo: consulta liviana cada 8 segundos, sin recargar la página.
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch(`/api/comercio/acceso/${token}/orders`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (cancelled || !Array.isArray(data?.orders)) return;

        setOrders(data.orders);
        const incoming = (data.orders as MerchantOrder[]).filter(
          (order) => order.status === "RECIBIDO" && !knownNewRef.current.has(order.id)
        );
        if (incoming.length > 0) {
          incoming.forEach((order) => knownNewRef.current.add(order.id));
          playKitchenAlert(incoming.length);
          setFlash(
            incoming.length === 1
              ? `🔔 Pedido nuevo ${incoming[0].orderNumber}. Acepta y ponlo en cocina.`
              : `🔔 ${incoming.length} pedidos nuevos. Acepta para enviarlos a cocina.`
          );
        }
      } catch {
        // Sin conexión: el próximo ciclo reintenta solo.
      }
    };

    load();
    const timer = window.setInterval(load, 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [token]);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 4500);
    return () => window.clearTimeout(timer);
  }, [flash]);

  const runAction = async (orderId: string, action: string) => {
    if (action === "cancel") {
      const confirmed = window.confirm(
        "¿Cancelar este pedido? El cliente y el repartidor recibirán el aviso."
      );
      if (!confirmed) return;
    }

    setBusy(`${orderId}:${action}`);
    setError(null);
    try {
      const res = await fetch(`/api/comercio/acceso/${token}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "No se pudo actualizar el pedido.");
        return;
      }
      const updated = data?.order;
      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId
            ? { ...order, status: updated?.status || order.status }
            : order
        )
      );
      const target = orders.find((order) => order.id === orderId);
      if (action === "accept") setFlash(`Pedido ${target?.orderNumber || ""} aceptado. ¡A cocinar!`);
      if (action === "ready") setFlash(`Pedido ${target?.orderNumber || ""} listo. Buscando repartidor...`);
      if (action === "cancel") setFlash(`Pedido ${target?.orderNumber || ""} cancelado.`);
    } catch {
      setError("Error de conexión. Revisa tu internet e intenta otra vez.");
    } finally {
      setBusy(null);
    }
  };

  const newOrders = orders.filter((order) => order.status === "RECIBIDO");
  const cooking = orders.filter((order) => order.status === "EN_PREPARACION");
  const onTheWay = orders.filter((order) =>
    ["LISTO_RECOJO", "ASIGNADO", "EN_CAMINO"].includes(order.status)
  );
  const salesToday = orders.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0);
  const sortedOrders = [...orders].sort((a, b) => {
    const byStatus =
      (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9);
    if (byStatus !== 0) return byStatus;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  const ring =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]";

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white">
        <div className="flex items-start justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A6A75]">
              Cocina · {merchant.cityName}
            </p>
            <h1 className="mt-1 font-display text-[22px] font-bold leading-tight text-[#2A1B2C]">
              {merchant.name}
            </h1>
            <p className="mt-1 flex items-start gap-1.5 text-[12.5px] leading-snug text-[#7A6A75]">
              <MapPin
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              {merchant.address || "Ivirgarzama"}
            </p>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
              merchant.isOpen
                ? "bg-[#EAF3EC] text-[#004D2E]"
                : "bg-[#FDF2CC] text-[#7A5200]"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                merchant.isOpen ? "bg-[#004D2E]" : "bg-[#C84B09]"
              }`}
              aria-hidden="true"
            />
            {merchant.isOpen ? "Abierto" : "Cerrado"}
          </span>
        </div>
        <div className="grid grid-cols-3 divide-x divide-[#EDE4D7] border-t border-[#EDE4D7]">
          <div className="px-3 py-3 text-center">
            <p className="text-[17px] font-bold tabular-nums text-[#C84B09]">
              {newOrders.length}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
              Nuevos
            </p>
          </div>
          <div className="px-3 py-3 text-center">
            <p className="text-[17px] font-bold tabular-nums text-[#2A1B2C]">
              {cooking.length}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
              En cocina
            </p>
          </div>
          <div className="px-3 py-3 text-center">
            <p className="text-[14px] font-bold tabular-nums leading-6 text-[#004D2E]">
              {money(salesToday)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
              En curso
            </p>
          </div>
        </div>
      </section>

      <MerchantProfileCard
        token={token}
        initial={{
          name: merchant.name,
          phone: merchant.phone,
          address: merchant.address,
        }}
      />

      {flash && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] px-3.5 py-3 text-[12.5px] font-semibold leading-snug text-[#004D2E]"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          {flash}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#F3C9BF] bg-[#FDF0EC] px-3.5 py-3 text-[12.5px] font-semibold leading-snug text-[#A22A1A]"
        >
          {error}
        </div>
      )}

      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[19px] font-bold leading-tight text-[#2A1B2C]">
            Pedidos de hoy
          </h2>
          <p className="mt-0.5 text-[12px] text-[#7A6A75]">
            Se actualiza solo cada 8 segundos
          </p>
        </div>
        {newOrders.length > 0 && (
          <span className="shrink-0 rounded-full bg-[#FBEADF] px-2.5 py-1 text-[11px] font-bold text-[#C84B09]">
            {newOrders.length} nuevo{newOrders.length === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {orders.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#D8CEC4] bg-white px-5 py-8 text-center">
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[#FDF2CC] text-[#402B42]">
            <ChefHat className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-3 text-[14px] font-bold text-[#2A1B2C]">
            Sin pedidos activos
          </p>
          <p className="mx-auto mt-1 max-w-xs text-[12.5px] leading-snug text-[#7A6A75]">
            Cuando TropiGO confirme un pedido, te llega el aviso por WhatsApp y
            aparece aquí con un botón para aceptarlo.
          </p>
        </div>
      )}

      {sortedOrders.map((order) => {
        const isNew = order.status === "RECIBIDO";
        const isCooking = order.status === "EN_PREPARACION";
        const busyKey = (action: string) => busy === `${order.id}:${action}`;
        const time = new Date(order.createdAt).toLocaleTimeString("es-BO", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "America/La_Paz",
        });
        const waiting = waitingLabel(order.createdAt, now);
        const minutesWaiting =
          now === null
            ? 0
            : Math.floor((now - new Date(order.createdAt).getTime()) / 60_000);
        const late = (isNew || isCooking) && minutesWaiting >= 15;
        const statusTone = isNew
          ? "bg-[#402B42] text-white"
          : isCooking
          ? "bg-[#FDF2CC] text-[#7A5200]"
          : order.status === "EN_CAMINO"
          ? "bg-[#FBEADF] text-[#C84B09]"
          : "bg-[#EAF3EC] text-[#004D2E]";

        return (
          <article
            key={order.id}
            aria-label={`Pedido ${order.orderNumber}`}
            className={`overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white ${
              late
                ? "border-l-4 border-l-[#BA1A1A]"
                : isNew
                ? "border-l-4 border-l-[#C84B09]"
                : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#EDE4D7] px-4 py-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  Pedido ·{" "}
                  <time dateTime={order.createdAt}>{time}</time>
                  {waiting && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold normal-case tracking-normal ${
                        late
                          ? "bg-[#FDF0EC] text-[#A22A1A]"
                          : "bg-[#FAF7F2] text-[#7A6A75]"
                      }`}
                    >
                      {waiting}
                    </span>
                  )}
                  {late && (
                    <span className="rounded-full bg-[#FDF0EC] px-2 py-0.5 text-[11px] font-bold normal-case tracking-normal text-[#A22A1A]">
                      Demorado
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-[15px] font-bold text-[#2A1B2C]">
                  {order.orderNumber}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${statusTone}`}
              >
                {STATUS_LABEL[order.status] || order.status}
              </span>
            </div>

            <div className="space-y-3 p-4 text-[13px]">
              <div className="rounded-xl border border-[#EDE4D7] p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  <Package className="h-3.5 w-3.5" aria-hidden="true" />
                  Detalle
                </p>
                <ul className="mt-1.5 space-y-1">
                  {order.items.map((item, index) => (
                    <li
                      key={index}
                      className="flex items-start justify-between gap-2"
                    >
                      <span className="font-semibold leading-snug text-[#2A1B2C]">
                        {item.quantity}x {item.name}
                        {item.variantName ? ` (${item.variantName})` : ""}
                        {item.specialInstructions ? (
                          <span className="mt-0.5 block text-[11.5px] font-normal leading-snug text-[#C84B09]">
                            {item.specialInstructions}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-[12px] tabular-nums text-[#7A6A75]">
                        {money(item.subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
                {order.customerNotes && (
                  <p className="mt-2 rounded-lg bg-[#FDF2CC] px-2.5 py-1.5 text-[12px] font-semibold leading-snug text-[#7A5200]">
                    Nota: {order.customerNotes}
                  </p>
                )}
              </div>

              <div className="rounded-xl bg-[#FAF7F2] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                      Entregar a
                    </p>
                    <p className="mt-0.5 text-[14px] font-bold text-[#2A1B2C]">
                      {order.customerName}
                    </p>
                    <p className="text-[12.5px] leading-snug text-[#2A1B2C]">
                      {order.deliveryAddressText}
                    </p>
                    {order.referencePoint && (
                      <p className="mt-0.5 text-[12px] leading-snug text-[#7A6A75]">
                        Ref: {order.referencePoint}
                      </p>
                    )}
                  </div>
                  {order.customerPhone && (
                    <a
                      href={`tel:${order.customerPhone}`}
                      className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 text-[11.5px] font-bold text-[#402B42] ring-1 ring-[#EDE4D7] ${ring}`}
                    >
                      <Phone className="h-3 w-3" aria-hidden="true" />
                      Llamar
                    </a>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#402B42] px-3.5 py-3 text-white">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#E6D9E8]">
                  {PAYMENT_LABELS[order.paymentMethod] ||
                    order.paymentMethod}{" "}
                  · Envío {money(order.deliveryFee)}
                </span>
                <span className="shrink-0 text-[14px] font-bold tabular-nums">
                  {money(order.totalAmount)}
                </span>
              </div>

              {order.riderName && (
                <p className="flex items-center gap-1.5 rounded-xl bg-[#EAF3EC] px-3 py-2 text-[12px] font-semibold text-[#004D2E]">
                  <Bike className="h-3.5 w-3.5" aria-hidden="true" />
                  Repartidor: {order.riderName}
                </p>
              )}

              {isNew && (
                <button
                  type="button"
                  disabled={busyKey("accept")}
                  onClick={() => runAction(order.id, "accept")}
                  className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F5C22B] px-4 text-[13px] font-bold text-[#402B42] transition-colors hover:bg-[#F0B914] disabled:opacity-60 ${ring}`}
                >
                  {busyKey("accept") ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <ChefHat className="h-4 w-4" aria-hidden="true" />
                  )}
                  Aceptar pedido · En cocina
                </button>
              )}

              {isCooking && (
                <button
                  type="button"
                  disabled={busyKey("ready")}
                  onClick={() => runAction(order.id, "ready")}
                  className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] disabled:opacity-60 ${ring}`}
                >
                  {busyKey("ready") ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <CheckCircle2
                      className="h-4 w-4"
                      aria-hidden="true"
                    />
                  )}
                  Pedido listo para recojo
                </button>
              )}

              {(isNew || isCooking) && (
                <button
                  type="button"
                  disabled={busyKey("cancel")}
                  onClick={() => runAction(order.id, "cancel")}
                  className={`inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#F3C9BF] bg-white px-4 text-[12px] font-bold text-[#A22A1A] transition-colors hover:bg-[#FDF0EC] disabled:opacity-60 ${ring}`}
                >
                  {busyKey("cancel") ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Cancelar pedido
                </button>
              )}

              {!isNew && !isCooking && (
                <p className="flex items-center justify-center gap-1.5 text-[12px] font-semibold leading-snug text-[#7A6A75]">
                  <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                  {order.status === "EN_CAMINO"
                    ? "El repartidor va en camino al cliente."
                    : "Esperando que el repartidor recoja el pedido."}
                </p>
              )}
            </div>
          </article>
        );
      })}

      {onTheWay.length > 0 && (
        <p className="flex items-center justify-center gap-1.5 text-[11.5px] leading-snug text-[#7A6A75]">
          <Store className="h-3 w-3 shrink-0" aria-hidden="true" />
          {onTheWay.length} pedido(s) en reparto. La cocina se actualiza sola y
          suena cuando entra un pedido nuevo.
        </p>
      )}
    </div>
  );
}
