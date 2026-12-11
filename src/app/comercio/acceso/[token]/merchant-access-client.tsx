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

  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-[#402B42] p-5 text-white shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#DEC4E0]">
              Cocina · {merchant.cityName}
            </p>
            <h1 className="mt-1 text-xl font-black leading-tight">{merchant.name}</h1>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-[#F2E6F3]">
              <MapPin className="h-3 w-3" />
              {merchant.address || "Ivirgarzama"}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wide ${
              merchant.isOpen ? "bg-emerald-400/20 text-emerald-100" : "bg-amber-400/20 text-amber-100"
            }`}
          >
            {merchant.isOpen ? "Abierto" : "Cerrado"}
          </span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-white/10 px-2 py-2">
            <p className="text-lg font-black">{newOrders.length}</p>
            <p className="text-[10px] uppercase tracking-wide text-[#DEC4E0]">Nuevos</p>
          </div>
          <div className="rounded-2xl bg-white/10 px-2 py-2">
            <p className="text-lg font-black">{cooking.length}</p>
            <p className="text-[10px] uppercase tracking-wide text-[#DEC4E0]">En cocina</p>
          </div>
          <div className="rounded-2xl bg-white/10 px-2 py-2">
            <p className="text-lg font-black">{money(salesToday)}</p>
            <p className="text-[10px] uppercase tracking-wide text-[#DEC4E0]">En curso</p>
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
        <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          {flash}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {orders.length === 0 && (
        <div className="rounded-3xl border border-dashed border-[#E0CBE2] bg-white p-8 text-center">
          <ChefHat className="mx-auto h-8 w-8 text-[#DEC4E0]" />
          <p className="mt-2 text-sm font-black text-[#402B42]">Sin pedidos activos</p>
          <p className="mt-1 text-xs text-[#52434E]">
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

        return (
          <article
            key={order.id}
            className={`overflow-hidden rounded-3xl border bg-white shadow-sm ${
              late
                ? "border-red-300 ring-2 ring-red-200/60"
                : isNew
                ? "border-[#573B59] ring-2 ring-[#DEC4E0]/40"
                : "border-[#E0CBE2]"
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#E6D9C8] bg-[#FBF7F1] px-4 py-3">
              <div>
                <p className="flex flex-wrap items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-[#573B59]">
                  Pedido · {time}
                  {waiting && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] normal-case tracking-normal ${
                        late
                          ? "bg-red-100 text-red-700"
                          : "bg-white text-[#573B59]"
                      }`}
                    >
                      {waiting}
                    </span>
                  )}
                </p>
                <p className="text-sm font-black text-[#402B42]">{order.orderNumber}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${
                  isNew
                    ? "bg-[#402B42] text-white"
                    : isCooking
                    ? "bg-amber-100 text-amber-800"
                    : "bg-blue-100 text-blue-800"
                }`}
              >
                {STATUS_LABEL[order.status] || order.status}
              </span>
            </div>

            <div className="space-y-3 px-4 py-4 text-xs">
              <div className="rounded-2xl border border-[#E6D9C8] p-3">
                <p className="flex items-center gap-1 text-[10px] font-black uppercase text-[#52434E]">
                  <Package className="h-3 w-3 text-[#573B59]" />
                  Detalle
                </p>
                <ul className="mt-1.5 space-y-1">
                  {order.items.map((item, index) => (
                    <li key={index} className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-[#1E1620]">
                        {item.quantity}x {item.name}
                        {item.variantName ? ` (${item.variantName})` : ""}
                        {item.specialInstructions ? (
                          <span className="block text-[10px] font-normal text-amber-700">
                            {item.specialInstructions}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-[11px] text-[#52434E]">
                        {money(item.subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
                {order.customerNotes && (
                  <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800">
                    Nota: {order.customerNotes}
                  </p>
                )}
              </div>

              <div className="rounded-2xl bg-[#FBF7F1] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-black uppercase text-[#52434E]">
                      Entregar a
                    </p>
                    <p className="mt-0.5 text-sm font-black text-[#1E1620]">
                      {order.customerName}
                    </p>
                    <p className="text-[11px] text-[#402B42]">{order.deliveryAddressText}</p>
                    {order.referencePoint && (
                      <p className="mt-0.5 text-[10px] text-[#52434E]">
                        Ref: {order.referencePoint}
                      </p>
                    )}
                  </div>
                  {order.customerPhone && (
                    <a
                      href={`tel:${order.customerPhone}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-[#402B42]"
                    >
                      <Phone className="h-3 w-3" />
                      Llamar
                    </a>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-[#402B42] px-3 py-2.5 text-white">
                <span className="text-[10px] font-black uppercase tracking-wide text-[#DEC4E0]">
                  {PAYMENT_LABELS[order.paymentMethod] || order.paymentMethod} · Envío{" "}
                  {money(order.deliveryFee)}
                </span>
                <span className="text-sm font-black">{money(order.totalAmount)}</span>
              </div>

              {order.riderName && (
                <p className="flex items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-2 text-[11px] font-semibold text-blue-800">
                  <Bike className="h-3.5 w-3.5" />
                  Repartidor: {order.riderName}
                </p>
              )}

              {isNew && (
                <button
                  type="button"
                  disabled={busyKey("accept")}
                  onClick={() => runAction(order.id, "accept")}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#402B42] px-4 py-3.5 text-sm font-black text-white transition hover:bg-[#4A2C54] disabled:opacity-60"
                >
                  {busyKey("accept") ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ChefHat className="h-4 w-4" />
                  )}
                  Aceptar pedido — En cocina
                </button>
              )}

              {isCooking && (
                <button
                  type="button"
                  disabled={busyKey("ready")}
                  onClick={() => runAction(order.id, "ready")}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3.5 text-sm font-black text-white transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {busyKey("ready") ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  ✅ Pedido listo para recojo
                </button>
              )}

              {(isNew || isCooking) && (
                <button
                  type="button"
                  disabled={busyKey("cancel")}
                  onClick={() => runAction(order.id, "cancel")}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-[11px] font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
                >
                  {busyKey("cancel") ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  Cancelar pedido
                </button>
              )}

              {!isNew && !isCooking && (
                <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#52434E]">
                  <Clock3 className="h-3.5 w-3.5" />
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
        <p className="flex items-center justify-center gap-1.5 text-[10px] text-[#52434E]">
          <Store className="h-3 w-3" />
          {onTheWay.length} pedido(s) en reparto. La cocina se actualiza sola y suena
          cuando entra un pedido nuevo.
        </p>
      )}
    </div>
  );
}
