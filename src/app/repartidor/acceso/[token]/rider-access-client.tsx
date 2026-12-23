"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  Banknote,
  Bike,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  Gift,
  History,
  KeyRound,
  Loader2,
  Map as MapIcon,
  MapPin,
  Navigation,
  Package,
  Phone,
  Radar,
  Star,
  Store,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Wallet,
} from "lucide-react";
import { RiderProfileCard } from "@/components/accounts/rider-profile-card";
import {
  IVIRGARZAMA_CENTER,
  IvirgarzamaInteractiveMap,
} from "@/components/map/ivirgarzama-map";
import type { AccessRide } from "@/lib/rides/access";

// La pestaña Mapa se carga recién al tocarla: el panel del rider (radar y
// carreras) no descarga el directorio ni el formulario en la primera pantalla.
const PlacesDirectory = dynamic(
  () =>
    import("@/components/map/places-directory").then(
      (mod) => mod.PlacesDirectory
    ),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        className="flex min-h-64 items-center justify-center rounded-2xl border border-[#EDE4D7] bg-white p-6 text-[13px] font-semibold text-[#7A6A75]"
      >
        <Loader2
          className="mr-2 h-4 w-4 animate-spin text-[#004D2E]"
          aria-hidden="true"
        />
        Cargando mapa…
      </div>
    ),
  }
);

/**
 * Puente nativo de la APK: mantiene el GPS activo con la pantalla apagada.
 * En el navegador no existe y se usa navigator.geolocation (solo en primer plano).
 */
type NativeLocationBridge = {
  isRunning?: () => boolean;
  start?: (token: string) => boolean;
  stop?: () => void;
  lastLocation?: () => string;
  version?: () => string;
};

function getNativeLocationBridge(): NativeLocationBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as { TropiGOLocation?: NativeLocationBridge })
    .TropiGOLocation;
  return bridge && typeof bridge.start === "function" ? bridge : null;
}

type AccessOrder = {
  id: string;
  orderNumber: string;
  status: string;
  isOffer?: boolean;
  offerExpiresAt?: string | null;
  deliveryAddressText: string;
  referencePoint: string | null;
  totalAmount: number;
  deliveryFee: number;
  paymentMethod: string;
  paymentStatus: string;
  riderAcceptedAt: string | null;
  riderArrivedAt: string | null;
  customerName: string;
  customerPhone: string | null;
  merchantName: string;
  merchantAddress: string | null;
  merchantPhone: string | null;
  merchantLatitude: number | null;
  merchantLongitude: number | null;
  customerLatitude: number | null;
  customerLongitude: number | null;
  scheduledFor?: string | null;
  isGift?: boolean;
  recipientName?: string | null;
  tipAmount?: number;
  requiresDeliveryPin?: boolean;
  items: { name: string; quantity: number }[];
};

type CompletedOrder = {
  id: string;
  orderNumber: string;
  deliveryFee: number;
  deliveryAddressText: string;
  deliveredAt: string;
};

type CompletedRide = {
  id: string;
  tripNumber: string;
  fareAmount: number;
  originAddress: string;
  destinationAddress: string;
  finishedAt: string;
};

type WeekDay = {
  key: string;
  label: string;
  amount: number;
  count: number;
};

type Tab = "radar" | "curso" | "ganancias" | "mapa" | "perfil";

const DAILY_GOAL = 10;

const money = (value: number) => `${Number(value || 0).toFixed(2)} Bs.`;

function vehicleLabel(value: string): string {
  const type = String(value || "").toUpperCase();
  if (type.includes("TORITO") || type.includes("TRIMOVIL")) {
    return "Torito / Trimóvil";
  }
  if (type.includes("BICICLETA")) return "Bicicleta";
  return "Moto";
}

function paymentLabel(method: string, status: string): string {
  if (status === "PAGADO_VERIFICADO") return "Pago verificado";
  if (method === "EFECTIVO") return "Cobrar en efectivo";
  return "Pago digital";
}

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function distanceKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const rad = (value: number) => (value * Math.PI) / 180;
  const earthKm = 6371;
  const dLat = rad(to.lat - from.lat);
  const dLng = rad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(from.lat)) *
      Math.cos(rad(to.lat)) *
      Math.sin(dLng / 2) ** 2;
  return earthKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function timeBolivia(value: string): string {
  try {
    return new Date(value).toLocaleTimeString("es-BO", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/La_Paz",
    });
  } catch {
    return "";
  }
}

function scheduledBolivia(value?: string | null): string {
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
    return "";
  }
}

export function RiderAccessClient({
  token,
  rider,
  initialOrders,
  completedToday,
  initialRides,
  completedRidesToday,
  weekDays,
  todayKey,
}: {
  token: string;
  rider: {
    id: string;
    name: string;
    phone: string;
    status?: string;
    vehicleType: string;
    plateNumber: string;
    cityName: string;
    rating: number;
    earnedBalance: number;
    totalDeliveries: number;
    totalRides: number;
  };
  initialOrders: AccessOrder[];
  completedToday: CompletedOrder[];
  initialRides: AccessRide[];
  completedRidesToday: CompletedRide[];
  weekDays: WeekDay[];
  todayKey: string;
}) {
  const [orders, setOrders] = useState<AccessOrder[]>(initialOrders);
  const [rides, setRides] = useState<AccessRide[]>(initialRides);
  const [completed, setCompleted] = useState<CompletedOrder[]>(completedToday);
  const [completedRides, setCompletedRides] =
    useState<CompletedRide[]>(completedRidesToday);
  const [week, setWeek] = useState<WeekDay[]>(weekDays);
  const [tab, setTab] = useState<Tab>(() =>
    initialOrders.length > 0 ||
    initialRides.some((ride) => ride.status !== "SOLICITADO")
      ? "curso"
      : "radar"
  );
  const [soundOn, setSoundOn] = useState(false);
  const [liveStatus, setLiveStatus] = useState<"live" | "reconnecting">("live");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [gpsEnabled, setGpsEnabled] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<"idle" | "sharing" | "error">("idle");
  const [gpsNote, setGpsNote] = useState<string | null>(null);
  const [nativeGps, setNativeGps] = useState(false);
  const [riderCoord, setRiderCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [openMapId, setOpenMapId] = useState<string | null>(null);
  // PIN de entrega (pedidos) y de abordaje (carreras). Se guarda por servicio
  // solo mientras se escribe; nunca se muestra ni se persiste.
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});
  const setPinDraft = (key: string, value: string) =>
    setPinDrafts((prev) => ({ ...prev, [key]: value.replace(/\D/g, "").slice(0, 4) }));
  const clearPinDraft = (key: string) =>
    setPinDrafts((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  const watchIdRef = useRef<number | null>(null);
  const nativeStartedRef = useRef(false);
  const knownOrdersRef = useRef<Set<string>>(
    new Set(initialOrders.map((order) => order.id))
  );
  const knownRidesRef = useRef<Set<string>>(
    new Set(initialRides.map((ride) => ride.id))
  );
  const dismissedRideIdsRef = useRef<Set<string>>(new Set());
  const failedPollsRef = useRef(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(false);
  const wakeLockRef = useRef<{ release?: () => Promise<void> } | null>(null);

  // Preferencia de sonido: se guarda en el celular y solo se activa con un
  // toque (los navegadores bloquean el audio automático).
  useEffect(() => {
    try {
      if (window.localStorage.getItem("tropigo.rider.sound") === "1") {
        setSoundOn(true);
        soundEnabledRef.current = true;
      }
    } catch {
      // Sin localStorage: el aviso visual y la vibración siguen funcionando.
    }
  }, []);

  // Si el sonido quedó activo de una sesión anterior, el navegador exige un
  // toque para habilitar el audio. El primer toque en la pantalla lo prepara
  // para que las siguientes ofertas sí suenen.
  useEffect(() => {
    if (!soundOn) return;

    const unlock = async () => {
      const AudioContextClass =
        window.AudioContext ||
        (window as typeof window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContextClass();
      }
      await audioContextRef.current.resume().catch(() => {});
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
    };

    document.addEventListener("pointerdown", unlock);
    document.addEventListener("keydown", unlock);
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
    };
  }, [soundOn]);

  // Mantener la pantalla encendida mientras el repartidor está en línea.
  useEffect(() => {
    if (!gpsEnabled) {
      wakeLockRef.current?.release?.().catch(() => {});
      wakeLockRef.current = null;
      return;
    }

    let cancelled = false;
    const request = async () => {
      try {
        const wakeLock = (
          navigator as Navigator & {
            wakeLock?: { request: (type: "screen") => Promise<{ release?: () => Promise<void> }> };
          }
        ).wakeLock;
        if (!wakeLock || cancelled) return;
        wakeLockRef.current = await wakeLock.request("screen");
      } catch {
        // El navegador o la APK pueden no permitirlo; no es bloqueante.
      }
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") request();
    };

    request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      wakeLockRef.current?.release?.().catch(() => {});
      wakeLockRef.current = null;
    };
  }, [gpsEnabled]);

  const playAlert = () => {
    if (!soundEnabledRef.current) return;
    const context = audioContextRef.current;
    if (!context) return;
    if (context.state === "suspended") context.resume().catch(() => {});
    const start = context.currentTime;
    [880, 660, 880].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      const at = start + index * 0.22;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.22, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.2);
    });
  };

  const toggleSound = async () => {
    if (soundOn) {
      setSoundOn(false);
      soundEnabledRef.current = false;
      try {
        window.localStorage.setItem("tropigo.rider.sound", "0");
      } catch {
        // sin persistencia
      }
      return;
    }

    const AudioContextClass =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) {
      setFlash("Este celular no permite sonidos de aviso.");
      return;
    }

    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContextClass();
    }
    await audioContextRef.current.resume().catch(() => {});
    soundEnabledRef.current = true;
    setSoundOn(true);
    try {
      window.localStorage.setItem("tropigo.rider.sound", "1");
    } catch {
      // sin persistencia
    }
    playAlert();
  };

  const addToToday = (amount: number) => {
    setWeek((prev) =>
      prev.map((day) =>
        day.key === todayKey
          ? { ...day, amount: day.amount + Number(amount || 0), count: day.count + 1 }
          : day
      )
    );
  };

  // Sincronizar servicios nuevos asignados por la central.
  useEffect(() => {
    setOrders(initialOrders);
    setCompleted(completedToday);
    initialOrders.forEach((order) => knownOrdersRef.current.add(order.id));
  }, [initialOrders, completedToday]);

  useEffect(() => {
    setRides(initialRides);
    setCompletedRides(completedRidesToday);
    initialRides.forEach((ride) => knownRidesRef.current.add(ride.id));
  }, [initialRides, completedRidesToday]);

  // Bandeja en vivo: cada 10 s aparecen las carreras nuevas sin recargar.
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch(`/api/repartidor/acceso/${token}/orders`, {
          cache: "no-store",
        });
        if (!res.ok) {
          failedPollsRef.current += 1;
          if (failedPollsRef.current >= 3) setLiveStatus("reconnecting");
          return;
        }
        const data = await res.json().catch(() => null);
        if (cancelled) return;

        const nextOrders = Array.isArray(data?.orders)
          ? (data.orders as AccessOrder[])
          : [];
        const nextRides = Array.isArray(data?.rides)
          ? (data.rides as AccessRide[]).filter(
              (ride) => !dismissedRideIdsRef.current.has(ride.id)
            )
          : [];

        const incomingOrders = nextOrders.filter(
          (order) => !knownOrdersRef.current.has(order.id)
        );
        const incomingRides = nextRides.filter(
          (ride) => !knownRidesRef.current.has(ride.id)
        );
        const incomingAssignedRides = incomingRides.filter(
          (ride) => ride.status !== "SOLICITADO"
        );
        incomingOrders.forEach((order) => knownOrdersRef.current.add(order.id));
        incomingRides.forEach((ride) => knownRidesRef.current.add(ride.id));

        failedPollsRef.current = 0;
        setLiveStatus("live");
        setOrders(nextOrders);
        setRides(nextRides);

        if (incomingOrders.length > 0 || incomingRides.length > 0) {
          if (typeof navigator !== "undefined" && navigator.vibrate) {
            navigator.vibrate([300, 120, 300, 120, 500]);
          }
          playAlert();

          if (incomingOrders.length > 0 || incomingAssignedRides.length > 0) {
            setTab("curso");
          }

          if (incomingOrders.length > 0) {
            setFlash(
              incomingOrders.length === 1
                ? `🛵 Nuevo pedido ${incomingOrders[0].orderNumber}. Toca Aceptar para tomarlo.`
                : `🛵 ${incomingOrders.length} pedidos nuevos asignados.`
            );
          } else if (incomingAssignedRides.length > 0) {
            setFlash(
              incomingAssignedRides.length === 1
                ? `🛺 Carrera ${incomingAssignedRides[0].tripNumber} asignada. Revisa el paso a seguir.`
                : `🛺 ${incomingAssignedRides.length} carreras asignadas.`
            );
          } else {
            setFlash(
              incomingRides.length === 1
                ? `🛺 Nueva carrera ${incomingRides[0].tripNumber} de ${incomingRides[0].passengerName}.`
                : `🛺 ${incomingRides.length} carreras nuevas disponibles.`
            );
          }
        }
      } catch {
        failedPollsRef.current += 1;
        if (failedPollsRef.current >= 3) setLiveStatus("reconnecting");
        // Sin conexión: el próximo ciclo reintenta solo.
      }
    };

    load();
    const timer = window.setInterval(load, 10_000);
    const refreshNow = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", refreshNow);
    window.addEventListener("online", refreshNow);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshNow);
      window.removeEventListener("online", refreshNow);
    };
  }, [token]);

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 4500);
    return () => window.clearTimeout(timer);
  }, [flash]);

  // Al abrir el panel en la APK: si el servicio ya está compartiendo (p.ej.
  // tras bloquear el celular o recargar la página), se refleja en la interfaz.
  useEffect(() => {
    const bridge = getNativeLocationBridge();
    setNativeGps(Boolean(bridge));
    if (bridge?.isRunning && bridge.isRunning()) {
      setGpsEnabled(true);
      setGpsStatus("sharing");
      setGpsNote("GPS en segundo plano activo. Puedes bloquear el celular.");
      try {
        const raw = bridge.lastLocation ? bridge.lastLocation() : "";
        if (raw) {
          const [lat, lng] = raw.split(",").map((value) => Number(value));
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            setRiderCoord({ lat, lng });
          }
        }
      } catch {
        /* sin coordenada todavía */
      }
    }
  }, []);

  useEffect(() => {
    const bridge = getNativeLocationBridge();

    if (!gpsEnabled) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (bridge?.stop && nativeStartedRef.current) bridge.stop();
      nativeStartedRef.current = false;
      setGpsStatus("idle");
      return;
    }

    // APK: servicio nativo en primer plano (sigue con la pantalla apagada).
    if (bridge?.start) {
      nativeStartedRef.current = true;
      setGpsStatus("sharing");
      setGpsNote("Compartiendo en segundo plano. Puedes bloquear el celular.");
      bridge.start(token);

      // Refrescar el punto del repartidor en el mapa con la última coordenada
      // que reportó el servicio nativo (la web no tiene acceso al GPS).
      const readNative = () => {
        try {
          const raw = bridge.lastLocation ? bridge.lastLocation() : "";
          if (!raw) return;
          const [lat, lng] = raw.split(",").map((value) => Number(value));
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            setRiderCoord({ lat, lng });
          }
        } catch {
          /* el puente aún no responde */
        }
      };
      readNative();
      let confirmed = false;
      const coordTimer = window.setInterval(() => {
        if (
          confirmed &&
          bridge.isRunning &&
          !bridge.isRunning()
        ) {
          setGpsEnabled(false);
          setGpsStatus("idle");
          setGpsNote(
            "El servicio de ubicación se detuvo. Actívalo de nuevo si sigues en turno."
          );
          return;
        }
        readNative();
      }, 8000);

      let attempts = 0;
      const timer = window.setInterval(() => {
        attempts += 1;
        if (bridge.isRunning && bridge.isRunning()) {
          confirmed = true;
          window.clearInterval(timer);
          setGpsStatus("sharing");
          setGpsNote("Compartiendo tu ubicación en segundo plano.");
        } else if (attempts >= 10) {
          window.clearInterval(timer);
          setGpsStatus("error");
          setGpsNote("Acepta el permiso de ubicación del celular para compartir.");
        }
      }, 1500);

      return () => {
        window.clearInterval(timer);
        window.clearInterval(coordTimer);
      };
    }

    if (!("geolocation" in navigator)) {
      setGpsStatus("error");
      setGpsNote("Este celular no tiene GPS disponible.");
      setGpsEnabled(false);
      return;
    }

    setGpsStatus("sharing");
    setGpsNote("Compartiendo tu ubicación con el cliente...");

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (position) => {
        setRiderCoord({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        try {
          const res = await fetch(`/api/repartidor/acceso/${token}/location`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            }),
          });
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data?.error || "No se pudo enviar la ubicación.");
          }
          setGpsStatus("sharing");
          setGpsNote(
            `Ubicación en vivo desde ${new Date().toLocaleTimeString("es-BO")}.`
          );
        } catch (err: any) {
          setGpsStatus("error");
          setGpsNote(err?.message || "No se pudo enviar la ubicación.");
        }
      },
      (err) => {
        setGpsStatus("error");
        setGpsNote(
          err.code === err.PERMISSION_DENIED
            ? "Permiso de ubicación denegado. Actívalo en el navegador."
            : "No se pudo obtener tu ubicación GPS."
        );
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 }
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [gpsEnabled, token]);

  const runAction = async (orderId: string, action: string, pin?: string) => {
    setBusy(`${orderId}:${action}`);
    setError(null);
    try {
      const res = await fetch(`/api/repartidor/acceso/${token}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, action, ...(pin ? { pin } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "No se pudo actualizar el pedido.");
        return;
      }
      clearPinDraft(`o:${orderId}`);

      const updated = data?.order;
      if (action === "delivered") {
        const finished = orders.find((order) => order.id === orderId);
        setOrders((prev) => prev.filter((order) => order.id !== orderId));
        if (finished) {
          setCompleted((prev) => [
            {
              id: finished.id,
              orderNumber: finished.orderNumber,
              deliveryFee: finished.deliveryFee,
              deliveryAddressText: finished.deliveryAddressText,
              deliveredAt: new Date().toISOString(),
            },
            ...prev,
          ]);
          addToToday(finished.deliveryFee);
        }
        setFlash(`Pedido ${finished?.orderNumber || ""} entregado. ¡Buen trabajo!`);
      } else {
        setOrders((prev) =>
          prev.map((order) =>
            order.id === orderId
              ? {
                  ...order,
                  status: updated?.status || order.status,
                  riderAcceptedAt: updated?.riderAcceptedAt || order.riderAcceptedAt,
                  riderArrivedAt: updated?.riderArrivedAt || order.riderArrivedAt,
                }
              : order
          )
        );
        if (action === "accept") setFlash("Pedido aceptado. Ya aparece en tu panel.");
        if (action === "arrived") setFlash("Marcaste que llegaste al local.");
        if (action === "pickup") setFlash("Pedido recogido. El cliente ya ve que vas en camino.");
      }
      if (action === "accept") {
        // Al tomar el servicio, el GPS se enciende para que el cliente vea el
        // vehículo en el mapa sin pasos extra.
        setGpsEnabled(true);
        setTab("curso");
      }
    } catch {
      setError("Error de conexión. Revisa tu internet e intenta otra vez.");
    } finally {
      setBusy(null);
    }
  };

  const runRideAction = async (
    rideId: string,
    action: "accept" | "start" | "finish",
    pin?: string
  ) => {
    const busyKey = `ride:${rideId}:${action}`;
    setBusy(busyKey);
    setError(null);
    try {
      const res = await fetch(
        `/api/repartidor/acceso/${token}/ride-action`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rideId, action, ...(pin ? { pin } : {}) }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "No se pudo actualizar la carrera.");
        return;
      }
      if (action === "start") clearPinDraft(`r:${rideId}`);

      if (action === "accept") {
        setRides((prev) =>
          prev.map((ride) =>
            ride.id === rideId
              ? {
                  ...ride,
                  status: "CONDUCTOR_ASIGNADO",
                  assignedRiderId: rider.id,
                }
              : ride
          )
        );
        setFlash("Carrera tomada. El pasajero ya ve tu vehículo en el mapa.");
        setGpsEnabled(true);
        setTab("curso");
      } else if (action === "start") {
        setRides((prev) =>
          prev.map((ride) =>
            ride.id === rideId ? { ...ride, status: "EN_CURSO" } : ride
          )
        );
        setFlash("Viaje iniciado. Lleva al pasajero a su destino.");
        setGpsEnabled(true);
        setTab("curso");
      } else {
        const finished = rides.find((ride) => ride.id === rideId);
        setRides((prev) => prev.filter((ride) => ride.id !== rideId));
        if (finished) {
          setCompletedRides((prev) => [
            {
              id: finished.id,
              tripNumber: finished.tripNumber,
              fareAmount: finished.fareAmount,
              originAddress: finished.originAddress,
              destinationAddress: finished.destinationAddress,
              finishedAt: new Date().toISOString(),
            },
            ...prev,
          ]);
          addToToday(finished.fareAmount);
        }
        setFlash(
          `Carrera ${finished?.tripNumber || ""} finalizada. ¡Buen trabajo!`
        );
      }
    } catch {
      setError("Error de conexión. Revisa tu internet e intenta otra vez.");
    } finally {
      setBusy(null);
    }
  };

  const rejectRide = (rideId: string) => {
    dismissedRideIdsRef.current.add(rideId);
    knownRidesRef.current.add(rideId);
    setRides((prev) => prev.filter((ride) => ride.id !== rideId));
    setFlash("Oferta descartada. Puedes seguir con otro servicio.");
  };

  const orderEarnings = completed.reduce(
    (sum, order) => sum + Number(order.deliveryFee || 0),
    0
  );
  const rideEarnings = completedRides.reduce(
    (sum, ride) => sum + Number(ride.fareAmount || 0),
    0
  );
  const earnings = orderEarnings + rideEarnings;
  const completedCount = completed.length + completedRides.length;
  // Radar: ofertas libres que el vehículo puede tomar. Servicios en curso:
  // pedidos y carreras ya asignados al trabajador.
  const offerRides = rides.filter(
    (ride) =>
      ride.status === "SOLICITADO" &&
      (!ride.assignedRiderId || ride.assignedRiderId === rider.id)
  );
  const activeRides = rides.filter(
    (ride) =>
      ride.assignedRiderId === rider.id && ride.status !== "SOLICITADO"
  );
  const visibleRides = activeRides;
  const offerCount = offerRides.length;
  const activeCount = orders.length + activeRides.length;
  const weekTotal = week.reduce((sum, day) => sum + day.amount, 0);
  const weekCount = week.reduce((sum, day) => sum + day.count, 0);
  const maxWeekAmount = Math.max(...week.map((day) => day.amount), 1);
  const displayName =
    rider.name.replace(/^\[DEMO\]\s*/i, "").trim() || rider.name;
  const firstName = displayName.split(" ")[0] || displayName;
  const supportUrl =
    "https://wa.me/59157770679?text=Hola%20TropiGO%2C%20necesito%20ayuda%20con%20mi%20panel%20de%20repartidor.";
  const feed = [
    ...completed.map((order) => ({
      id: `order-${order.id}`,
      kind: "Delivery" as const,
      title: order.orderNumber,
      detail: order.deliveryAddressText,
      amount: Number(order.deliveryFee || 0),
      at: order.deliveredAt,
    })),
    ...completedRides.map((ride) => ({
      id: `ride-${ride.id}`,
      kind: "Carrera" as const,
      title: ride.tripNumber,
      detail: `${ride.originAddress} → ${ride.destinationAddress}`,
      amount: Number(ride.fareAmount || 0),
      at: ride.finishedAt,
    })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  const ring =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]";

  return (
    <div className="space-y-4 pb-28">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#FDF2CC] text-[15px] font-bold text-[#402B42]"
            aria-hidden="true"
          >
            {initials(displayName)}
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A6A75]">
              TropiGO Driver
            </p>
            <h1 className="truncate font-display text-[21px] font-bold leading-tight text-[#2A1B2C]">
              Hola, {firstName}
            </h1>
            <p className="truncate text-[12px] text-[#7A6A75]">
              {vehicleLabel(rider.vehicleType)} ·{" "}
              {rider.plateNumber || "Sin placa"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setGpsEnabled((prev) => !prev)}
          aria-pressed={gpsEnabled}
          aria-label={
            gpsEnabled
              ? "En línea. Toca para salir de línea y dejar de compartir ubicación"
              : "Fuera de línea. Toca para entrar en línea y compartir ubicación"
          }
          className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-bold transition-colors ${ring} ${
            gpsEnabled
              ? "bg-[#EAF3EC] text-[#004D2E] ring-1 ring-[#CBE3D4]"
              : "border border-[#EDE4D7] bg-white text-[#7A6A75]"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              gpsEnabled ? "bg-[#004D2E]" : "bg-[#B8AAB3]"
            }`}
            aria-hidden="true"
          />
          {gpsEnabled ? "En línea" : "Fuera de línea"}
        </button>
      </header>

      <section className="overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white">
        <div className="grid grid-cols-3 divide-x divide-[#EDE4D7]">
          <div className="px-3 py-3.5 text-center">
            <p className="text-[17px] font-bold tabular-nums text-[#2A1B2C]">
              {money(earnings)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
              Hoy
            </p>
          </div>
          <div className="px-3 py-3.5 text-center">
            <p className="text-[17px] font-bold tabular-nums text-[#2A1B2C]">
              {completedCount}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
              Servicios
            </p>
          </div>
          <div className="px-3 py-3.5 text-center">
            <p className="flex items-center justify-center gap-1 text-[17px] font-bold tabular-nums text-[#2A1B2C]">
              {rider.rating.toFixed(1)}
              <Star
                className="h-3.5 w-3.5 fill-[#F5C22B] text-[#F5C22B]"
                aria-hidden="true"
              />
            </p>
            <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
              Calificación
            </p>
          </div>
        </div>

        <div className="border-t border-[#EDE4D7] p-3">
          <button
            type="button"
            onClick={() => setGpsEnabled((prev) => !prev)}
            aria-pressed={gpsEnabled}
            className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-bold transition-colors ${ring} ${
              gpsEnabled
                ? "bg-[#EAF3EC] text-[#004D2E] ring-1 ring-[#CBE3D4]"
                : "bg-[#F5C22B] text-[#402B42] hover:bg-[#F0B914]"
            }`}
          >
            <Navigation className="h-4 w-4" aria-hidden="true" />
            {gpsEnabled
              ? "Compartiendo ubicación · toca para salir"
              : nativeGps
              ? "Entrar en línea · GPS en segundo plano"
              : "Entrar en línea y compartir GPS"}
          </button>
          <div className="mt-2 flex items-center justify-between gap-2 text-[12px]">
            <span className="text-[#7A6A75]">
              {gpsEnabled
                ? "Tu vehículo se ve en el mapa del cliente"
                : "Entra en línea para recibir servicios"}
            </span>
            <span
              className={`inline-flex shrink-0 items-center gap-1 font-semibold ${
                liveStatus === "live" ? "text-[#004D2E]" : "text-[#A15C00]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  liveStatus === "live" ? "bg-[#004D2E]" : "bg-[#C84B09]"
                }`}
                aria-hidden="true"
              />
              {liveStatus === "live" ? "En vivo" : "Reconectando…"}
            </span>
          </div>
          {gpsNote && (
            <p
              className={`mt-2 text-[12px] leading-snug ${
                gpsStatus === "error" ? "text-[#A22A1A]" : "text-[#7A6A75]"
              }`}
            >
              {gpsNote}
            </p>
          )}
          {!nativeGps && !gpsEnabled && (
            <p className="mt-1.5 text-[11.5px] leading-snug text-[#7A6A75]">
              Instala la APK de TropiGO para seguir compartiendo con la pantalla
              apagada.
            </p>
          )}
        </div>
      </section>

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

      {tab === "radar" && (
        <div className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-[19px] font-bold leading-tight text-[#2A1B2C]">
                Carreras disponibles
                {gpsEnabled && offerCount > 0 ? ` (${offerCount})` : ""}
              </h2>
              <p className="mt-0.5 text-[12px] text-[#7A6A75]">
                Auto-radar activo · cada 10 s
              </p>
            </div>
            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={soundOn}
              aria-label={
                soundOn
                  ? "Aviso activo. Desactivar sonido de avisos"
                  : "Activar aviso. Activar sonido de avisos"
              }
              className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-bold transition-colors ${ring} ${
                soundOn
                  ? "border-[#CBE3D4] bg-[#EAF3EC] text-[#004D2E]"
                  : "border-[#EDE4D7] bg-white text-[#7A6A75]"
              }`}
            >
              {soundOn ? (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {soundOn ? "Aviso activo" : "Activar aviso"}
            </button>
          </div>

          {activeCount > 0 && (
            <button
              type="button"
              onClick={() => setTab("curso")}
              className={`flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-[#F3E2A8] bg-[#FDF2CC] px-3.5 py-2.5 text-left ${ring}`}
            >
              <span className="flex items-center gap-2 text-[12.5px] font-bold text-[#7A5200]">
                <Bike className="h-4 w-4" aria-hidden="true" />
                Tienes {activeCount} servicio{activeCount === 1 ? "" : "s"} en
                curso
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-bold text-[#7A5200]">
                Ver
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
          )}

          {!gpsEnabled ? (
            <div className="rounded-2xl border border-dashed border-[#D8CEC4] bg-white px-5 py-8 text-center">
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[#FDF2CC] text-[#402B42]">
                <Radar className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-[14px] font-bold text-[#2A1B2C]">
                Entra en línea para ver carreras
              </p>
              <p className="mx-auto mt-1 max-w-xs text-[12.5px] leading-snug text-[#7A6A75]">
                Con el GPS activo recibes ofertas de pasajeros y tu vehículo se
                muestra en el mapa del cliente.
              </p>
              <button
                type="button"
                onClick={() => setGpsEnabled(true)}
                className={`mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#F5C22B] px-5 text-[13px] font-bold text-[#402B42] transition-colors hover:bg-[#F0B914] ${ring}`}
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                Entrar en línea
              </button>
            </div>
          ) : offerCount === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8CEC4] bg-white px-5 py-8 text-center">
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[#EAF3EC] text-[#004D2E]">
                <Radar className="h-5 w-5 animate-pulse" aria-hidden="true" />
              </span>
              <p className="mt-3 text-[14px] font-bold text-[#2A1B2C]">
                Radar activo
              </p>
              <p className="mx-auto mt-1 max-w-xs text-[12.5px] leading-snug text-[#7A6A75]">
                Cuando un pasajero pida una carrera, aparecerá aquí con aviso y
                sonido. Mantén la app abierta y el GPS encendido.
              </p>
            </div>
          ) : (
            offerRides.map((ride) => {
              const acceptBusy = busy === `ride:${ride.id}:accept`;
              const from =
                riderCoord && ride.originLat != null && ride.originLng != null
                  ? distanceKm(riderCoord, {
                      lat: ride.originLat,
                      lng: ride.originLng,
                    })
                  : null;

              return (
                <article
                  key={ride.id}
                  className="rounded-2xl border border-[#EDE4D7] border-l-4 border-l-[#C84B09] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-[#FBEADF] px-2 py-1 text-[11px] font-bold text-[#C84B09]">
                        Viaje {vehicleLabel(ride.vehicleType)}
                      </span>
                      <span className="rounded-md bg-[#FAF7F2] px-2 py-1 text-[11px] font-semibold text-[#7A6A75]">
                        {paymentLabel(ride.paymentMethod, ride.paymentStatus)}
                      </span>
                      {from != null && (
                        <span className="text-[11.5px] font-semibold text-[#7A6A75]">
                          a {from.toFixed(1)} km
                        </span>
                      )}
                    </div>
                    <p className="shrink-0 text-[18px] font-bold tabular-nums text-[#004D2E]">
                      {money(ride.fareAmount)}
                    </p>
                  </div>

                  <div className="mt-3 space-y-2">
                    <div className="flex items-start gap-2">
                      <span
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#004D2E]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                          Recoger en
                        </p>
                        <p className="text-[13.5px] font-semibold leading-snug text-[#2A1B2C]">
                          {ride.originAddress}
                        </p>
                      </div>
                    </div>
                    <div
                      className="ml-1 h-3 border-l-2 border-dashed border-[#D8CEC4]"
                      aria-hidden="true"
                    />
                    <div className="flex items-start gap-2">
                      <span
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#C84B09]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                          Llevar a
                        </p>
                        <p className="text-[13.5px] font-semibold leading-snug text-[#2A1B2C]">
                          {ride.destinationAddress}
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="mt-2.5 text-[12px] text-[#7A6A75]">
                    Pasajero: {ride.passengerName}
                  </p>
                  {ride.passengerNotes && (
                    <p className="mt-2 rounded-lg bg-[#FDF2CC] px-3 py-2 text-[12px] font-semibold leading-snug text-[#7A5200]">
                      Nota: {ride.passengerNotes}
                    </p>
                  )}
                  {ride.scheduledFor && (
                    <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-[#F2E9F3] px-3 py-2 text-[12px] font-semibold text-[#402B42]">
                      <Clock3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Programado: {scheduledBolivia(ride.scheduledFor)}
                    </p>
                  )}
                  {ride.stops && ride.stops.length > 0 && (
                    <p className="mt-2 text-[12px] leading-snug text-[#7A6A75]">
                      Paradas: {ride.stops.map((stop) => stop.address).join(" · ")}
                    </p>
                  )}
                  {(ride.tipAmount ?? 0) > 0 && (
                    <p className="mt-2 rounded-lg bg-[#FDF2CC] px-3 py-2 text-[12px] font-semibold text-[#7A5200]">
                      Propina en efectivo del pasajero: {money(ride.tipAmount || 0)} (aparte de la tarifa)
                    </p>
                  )}

                  <div className="mt-3 grid grid-cols-12 gap-2">
                    <button
                      type="button"
                      onClick={() => rejectRide(ride.id)}
                      className={`col-span-4 min-h-12 rounded-xl border border-[#EDE4D7] bg-white px-3 text-[12.5px] font-bold text-[#7A6A75] transition-colors hover:bg-[#FAF7F2] ${ring}`}
                    >
                      Omitir
                    </button>
                    <button
                      type="button"
                      disabled={acceptBusy}
                      onClick={() => runRideAction(ride.id, "accept")}
                      className={`col-span-8 inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-3 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] disabled:opacity-60 ${ring}`}
                    >
                      {acceptBusy ? (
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
                      Aceptar carrera
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {tab === "curso" && (
        <div className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-[19px] font-bold leading-tight text-[#2A1B2C]">
                Servicios en curso
                <span className="ml-1.5 text-[15px] font-semibold text-[#7A6A75]">
                  {activeCount}
                </span>
              </h2>
              <p className="mt-0.5 text-[12px] text-[#7A6A75]">
                Pedidos y carreras asignados a ti
              </p>
            </div>
            <span
              className={`shrink-0 text-[11.5px] font-semibold ${
                liveStatus === "live" ? "text-[#004D2E]" : "text-[#A15C00]"
              }`}
            >
              {liveStatus === "live" ? "En vivo · cada 10 s" : "Reconectando…"}
            </span>
          </div>

          {orders.length === 0 && visibleRides.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8CEC4] bg-white px-5 py-8 text-center">
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[#F2E9F3] text-[#402B42]">
                <Bike className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-[14px] font-bold text-[#2A1B2C]">
                Sin servicios en curso
              </p>
              <p className="mx-auto mt-1 max-w-xs text-[12.5px] leading-snug text-[#7A6A75]">
                Cuando la central te asigne un pedido o tomes una carrera,
                aparecerá aquí con el paso a seguir.
              </p>
              <button
                type="button"
                onClick={() => setTab("radar")}
                className={`mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-5 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] ${ring}`}
              >
                <Radar className="h-4 w-4" aria-hidden="true" />
                Ver carreras disponibles
              </button>
            </div>
          ) : (
            <>
              {orders.map((order) => {
                const accepted = Boolean(order.riderAcceptedAt);
                const arrived = Boolean(order.riderArrivedAt);
                const enCamino = order.status === "EN_CAMINO";
                const isOffer = Boolean(order.isOffer);
                const paid = order.paymentStatus === "PAGADO_VERIFICADO";
                const busyKey = (action: string) =>
                  busy === `${order.id}:${action}`;
                const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  `${order.deliveryAddressText}, ${rider.cityName}, Bolivia`
                )}`;
                const steps = [
                  "Asignada",
                  "Aceptada",
                  "En el local",
                  "En camino",
                  "Entregado",
                ];
                const step = enCamino ? 3 : arrived ? 2 : accepted ? 1 : 0;
                const statusLabel = isOffer
                  ? "Oferta"
                  : enCamino
                  ? "En camino"
                  : accepted
                  ? "En recojo"
                  : "Nueva";

                return (
                  <article
                    key={order.id}
                    className="overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[#EDE4D7] px-4 py-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                          Pedido
                        </p>
                        <p className="text-[15px] font-bold text-[#2A1B2C]">
                          {order.orderNumber}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          isOffer
                            ? "bg-[#FDF2CC] text-[#7A5200]"
                            : enCamino
                            ? "bg-[#FBEADF] text-[#C84B09]"
                            : accepted
                            ? "bg-[#FDF2CC] text-[#7A5200]"
                            : "bg-[#402B42] text-white"
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <div className="space-y-3 p-4 text-[13px]">
                      {isOffer && (
                        <div className="flex items-start gap-2 rounded-xl border border-[#F3E2A8] bg-[#FDF2CC] px-3 py-2.5 text-[12px] font-semibold leading-snug text-[#7A5200]">
                          <Clock3
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            Oferta con tiempo limitado. Acepta ahora o pasa al
                            siguiente repartidor.
                          </span>
                        </div>
                      )}

                      {order.scheduledFor && (
                        <p className="flex items-center gap-1.5 rounded-xl bg-[#F2E9F3] px-3 py-2.5 text-[12px] font-semibold text-[#402B42]">
                          <Clock3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Programado: {scheduledBolivia(order.scheduledFor)}
                        </p>
                      )}

                      {order.isGift && (
                        <p className="flex items-center gap-1.5 rounded-xl bg-[#F2E9F3] px-3 py-2.5 text-[12px] font-semibold text-[#402B42]">
                          <Gift className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Es un regalo para {order.recipientName || "el destinatario"}. Confirma con esa persona al entregar.
                        </p>
                      )}

                      {(order.tipAmount ?? 0) > 0 && (
                        <p className="rounded-xl bg-[#FDF2CC] px-3 py-2.5 text-[12px] font-semibold text-[#7A5200]">
                          Propina en efectivo del cliente: {money(order.tipAmount || 0)} (se cobra aparte del pedido)
                        </p>
                      )}

                      <div className="rounded-xl bg-[#FAF7F2] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                            <Store
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Recoger en
                          </span>
                          {order.merchantPhone && (
                            <a
                              href={`tel:${order.merchantPhone}`}
                              className={`inline-flex min-h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-[11.5px] font-bold text-[#402B42] ring-1 ring-[#EDE4D7] ${ring}`}
                            >
                              <Phone
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              Llamar
                            </a>
                          )}
                        </div>
                        <p className="mt-1 text-[14px] font-bold text-[#2A1B2C]">
                          {order.merchantName}
                        </p>
                        <p className="text-[12px] leading-snug text-[#7A6A75]">
                          {order.merchantAddress || "Ivirgarzama"}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#EDE4D7] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                            <MapPin
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Entregar a
                          </span>
                          {order.customerPhone && (
                            <a
                              href={`tel:${order.customerPhone}`}
                              className={`inline-flex min-h-8 items-center gap-1 rounded-lg bg-[#FAF7F2] px-2.5 text-[11.5px] font-bold text-[#402B42] ${ring}`}
                            >
                              <Phone
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              Llamar
                            </a>
                          )}
                        </div>
                        <p className="mt-1 text-[14px] font-bold text-[#2A1B2C]">
                          {order.customerName}
                        </p>
                        <p className="text-[12px] font-semibold leading-snug text-[#2A1B2C]">
                          {order.deliveryAddressText}
                        </p>
                        {order.referencePoint && (
                          <p className="mt-1.5 rounded-lg bg-[#FDF2CC] px-2.5 py-1.5 text-[12px] font-semibold leading-snug text-[#7A5200]">
                            Ref: {order.referencePoint}
                          </p>
                        )}
                      </div>

                      {order.items.length > 0 && (
                        <div className="rounded-xl border border-[#EDE4D7] p-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                            <Package
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Paquete
                          </p>
                          <ul className="mt-1.5 space-y-0.5">
                            {order.items.map((item, index) => (
                              <li
                                key={index}
                                className="flex justify-between gap-2 text-[12.5px] text-[#2A1B2C]"
                              >
                                <span className="font-semibold">
                                  {item.quantity}x {item.name}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 rounded-xl bg-[#402B42] px-3.5 py-3 text-white">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#E6D9E8]">
                          <Wallet
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          {paid
                            ? "Pago verificado"
                            : order.paymentMethod === "EFECTIVO"
                            ? "Cobrar al entregar"
                            : "Cobro pendiente"}
                        </span>
                        <span className="text-[14px] font-bold">
                          {paid ? "Pagado" : money(order.totalAmount)}
                        </span>
                      </div>

                      <div
                        role="progressbar"
                        aria-valuemin={1}
                        aria-valuemax={5}
                        aria-valuenow={step + 1}
                        aria-valuetext={steps[step]}
                        aria-label="Estado de la entrega"
                        className="rounded-xl border border-[#EDE4D7] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                            <Clock3
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Estado de la entrega
                          </span>
                          <span className="text-[11.5px] font-bold text-[#004D2E]">
                            {step + 1}/5
                          </span>
                        </div>
                        <div className="mt-2 flex gap-1" aria-hidden="true">
                          {steps.map((label, index) => (
                            <span
                              key={label}
                              className={`h-1.5 flex-1 rounded-full ${
                                index <= step
                                  ? "bg-[#004D2E]"
                                  : "bg-[#EDE4D7]"
                              }`}
                            />
                          ))}
                        </div>
                        <p className="mt-1.5 text-[12px] font-semibold text-[#2A1B2C]">
                          {steps[step]}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMapId(
                              openMapId === order.id ? null : order.id
                            )
                          }
                          aria-expanded={openMapId === order.id}
                          aria-controls={`mapa-${order.id}`}
                          className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#EDE4D7] bg-white px-3 text-[12px] font-bold text-[#402B42] transition-colors hover:bg-[#FAF7F2] ${ring}`}
                        >
                          <MapPin
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          {openMapId === order.id ? "Ocultar mapa" : "Mapa"}
                          {openMapId === order.id ? (
                            <ChevronUp
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronDown
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-3 text-[12px] font-bold text-white transition-colors hover:bg-[#003B23] ${ring}`}
                        >
                          <Navigation
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Google Maps
                        </a>
                      </div>

                      {openMapId === order.id && (
                        <div id={`mapa-${order.id}`} className="space-y-2">
                          <IvirgarzamaInteractiveMap
                            mode="tracking"
                            heightClass="h-60"
                            origin={
                              order.merchantLatitude != null &&
                              order.merchantLongitude != null
                                ? {
                                    lat: order.merchantLatitude,
                                    lng: order.merchantLongitude,
                                    label: order.merchantName,
                                  }
                                : IVIRGARZAMA_CENTER
                            }
                            destination={
                              order.customerLatitude != null &&
                              order.customerLongitude != null
                                ? {
                                    lat: order.customerLatitude,
                                    lng: order.customerLongitude,
                                    label: order.customerName,
                                  }
                                : null
                            }
                            riderLocation={riderCoord}
                            riderVehicleType={rider.vehicleType}
                          />
                          {!riderCoord && (
                            <p className="rounded-lg bg-[#FDF2CC] px-3 py-2 text-[12px] font-semibold leading-snug text-[#7A5200]">
                              Entra en línea arriba para que el cliente vea tu
                              vehículo en el mapa.
                            </p>
                          )}
                          {order.customerLatitude == null && (
                            <p className="rounded-lg bg-[#F2E9F3] px-3 py-2 text-[12px] font-semibold leading-snug text-[#573B59]">
                              El cliente no dejó GPS exacto. Usa “Google Maps”
                              con la dirección y su referencia.
                            </p>
                          )}
                        </div>
                      )}

                      <p className="flex items-center justify-center gap-1.5 rounded-xl bg-[#FAF7F2] px-3 py-2 text-[11.5px] font-semibold text-[#7A6A75]">
                        <Wallet
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        Envío para el repartidor:{" "}
                        {money(order.deliveryFee)}
                      </p>

                      {!accepted && (
                        <button
                          type="button"
                          disabled={busyKey("accept")}
                          onClick={() => runAction(order.id, "accept")}
                          className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] disabled:opacity-60 ${ring}`}
                        >
                          {busyKey("accept") ? (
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
                          {isOffer ? "Aceptar oferta" : "Aceptar pedido"}
                        </button>
                      )}

                      {accepted && !arrived && (
                        <button
                          type="button"
                          disabled={busyKey("arrived")}
                          onClick={() => runAction(order.id, "arrived")}
                          className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F5C22B] px-4 text-[13px] font-bold text-[#402B42] transition-colors hover:bg-[#F0B914] disabled:opacity-60 ${ring}`}
                        >
                          {busyKey("arrived") ? (
                            <Loader2
                              className="h-4 w-4 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Store
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                          )}
                          Estoy en el local
                        </button>
                      )}

                      {accepted && arrived && !enCamino && (
                        <button
                          type="button"
                          disabled={busyKey("pickup")}
                          onClick={() => runAction(order.id, "pickup")}
                          className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#C84B09] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#A93D06] disabled:opacity-60 ${ring}`}
                        >
                          {busyKey("pickup") ? (
                            <Loader2
                              className="h-4 w-4 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Bike
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                          )}
                          Recogí el pedido · En camino
                        </button>
                      )}

                      {enCamino && order.requiresDeliveryPin && (
                        <div className="rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] p-3">
                          <label
                            htmlFor={`order-pin-${order.id}`}
                            className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-[#004D2E]"
                          >
                            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                            PIN de entrega (4 dígitos)
                          </label>
                          <input
                            id={`order-pin-${order.id}`}
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={4}
                            pattern="[0-9]*"
                            placeholder="••••"
                            value={pinDrafts[`o:${order.id}`] || ""}
                            onChange={(e) => setPinDraft(`o:${order.id}`, e.target.value)}
                            className="mt-1.5 h-12 w-full rounded-xl border border-[#CBE3D4] bg-white px-3 text-center font-mono text-xl font-black tracking-[0.4em] text-[#004D2E] outline-none focus:border-[#004D2E]"
                          />
                          <p className="mt-1.5 text-[11px] leading-snug text-[#2F5F45]">
                            Pídeselo al cliente solo cuando le entregues el pedido. Tienes pocos intentos por seguridad.
                          </p>
                        </div>
                      )}

                      {enCamino && (
                        <button
                          type="button"
                          disabled={
                            busyKey("delivered") ||
                            (Boolean(order.requiresDeliveryPin) &&
                              (pinDrafts[`o:${order.id}`] || "").length !== 4)
                          }
                          onClick={() =>
                            runAction(
                              order.id,
                              "delivered",
                              order.requiresDeliveryPin
                                ? pinDrafts[`o:${order.id}`] || ""
                                : undefined
                            )
                          }
                          className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] disabled:opacity-60 ${ring}`}
                        >
                          {busyKey("delivered") ? (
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
                          Entregado al cliente
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}

              {visibleRides.length > 0 && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <h3 className="text-[12px] font-bold uppercase tracking-wide text-[#7A6A75]">
                    Carreras en curso ({visibleRides.length})
                  </h3>
                  <span className="rounded-full bg-[#FBEADF] px-2.5 py-1 text-[11px] font-bold text-[#C84B09]">
                    En curso
                  </span>
                </div>
              )}

              {visibleRides.map((ride) => {
                const onTrip = ride.status === "EN_CURSO";
                const rideBusy = (action: string) =>
                  busy === `ride:${ride.id}:${action}`;
                const mapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
                  `${ride.originAddress}, ${rider.cityName}, Bolivia`
                )}&destination=${encodeURIComponent(
                  `${ride.destinationAddress}, ${rider.cityName}, Bolivia`
                )}`;

                return (
                  <article
                    key={ride.id}
                    className="overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[#EDE4D7] px-4 py-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                          Carrera de pasajero
                        </p>
                        <p className="text-[15px] font-bold text-[#2A1B2C]">
                          {ride.tripNumber}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          onTrip
                            ? "bg-[#FBEADF] text-[#C84B09]"
                            : "bg-[#FDF2CC] text-[#7A5200]"
                        }`}
                      >
                        {onTrip ? "En viaje" : "Asignada"}
                      </span>
                    </div>

                    <div className="space-y-3 p-4 text-[13px]">
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF7F2] p-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                            Pasajero
                          </p>
                          <p className="mt-0.5 truncate text-[14px] font-bold text-[#2A1B2C]">
                            {ride.passengerName}
                          </p>
                          <p className="text-[12px] text-[#7A6A75]">
                            {ride.vehicleType === "TORITO_TRIMOVIL" ||
                            String(ride.vehicleType)
                              .toUpperCase()
                              .includes("TORITO")
                              ? "Torito / Trimóvil"
                              : "Moto"}
                          </p>
                        </div>
                        {ride.passengerPhone && (
                          <a
                            href={`tel:${ride.passengerPhone}`}
                            className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 text-[11.5px] font-bold text-[#402B42] ring-1 ring-[#EDE4D7] ${ring}`}
                          >
                            <Phone
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            Llamar
                          </a>
                        )}
                      </div>

                      <div className="space-y-2 rounded-xl border border-[#EDE4D7] p-3">
                        <div className="flex items-start gap-2">
                          <span
                            className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#004D2E]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                              Recoger en
                            </p>
                            <p className="text-[12.5px] font-semibold leading-snug text-[#2A1B2C]">
                              {ride.originAddress}
                            </p>
                          </div>
                        </div>
                        <div
                          className="ml-1 h-3 border-l-2 border-dashed border-[#D8CEC4]"
                          aria-hidden="true"
                        />
                        <div className="flex items-start gap-2">
                          <span
                            className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#C84B09]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                              Llevar a
                            </p>
                            <p className="text-[12.5px] font-semibold leading-snug text-[#2A1B2C]">
                              {ride.destinationAddress}
                            </p>
                          </div>
                        </div>
                      </div>

                      {ride.scheduledFor && (
                        <p className="flex items-center gap-1.5 rounded-xl bg-[#F2E9F3] px-3 py-2.5 text-[12px] font-semibold text-[#402B42]">
                          <Clock3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Programado: {scheduledBolivia(ride.scheduledFor)}
                        </p>
                      )}

                      {ride.passengerNotes && (
                        <p className="rounded-lg bg-[#FDF2CC] px-3 py-2 text-[12px] font-semibold leading-snug text-[#7A5200]">
                          Nota: {ride.passengerNotes}
                        </p>
                      )}

                      {ride.stops && ride.stops.length > 0 && (
                        <div className="rounded-xl border border-[#EDE4D7] p-3">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                            Paradas intermedias
                          </p>
                          <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[12.5px] font-semibold text-[#2A1B2C]">
                            {ride.stops.map((stop, index) => (
                              <li key={index}>{stop.address}</li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {(ride.tipAmount ?? 0) > 0 && (
                        <p className="rounded-xl bg-[#FDF2CC] px-3 py-2.5 text-[12px] font-semibold text-[#7A5200]">
                          Propina en efectivo del pasajero: {money(ride.tipAmount || 0)} (aparte de la tarifa)
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 rounded-xl bg-[#402B42] px-3.5 py-3 text-white">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#E6D9E8]">
                          <Wallet
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          {ride.paymentStatus === "PAGADO_VERIFICADO"
                            ? "Pago verificado"
                            : "Cobrar al pasajero"}
                        </span>
                        <span className="text-[14px] font-bold">
                          {ride.paymentStatus === "PAGADO_VERIFICADO"
                            ? "Pagado"
                            : money(ride.fareAmount)}
                        </span>
                      </div>

                      <IvirgarzamaInteractiveMap
                        mode="tracking"
                        heightClass="h-56"
                        origin={
                          ride.originLat != null && ride.originLng != null
                            ? {
                                lat: ride.originLat,
                                lng: ride.originLng,
                                label: ride.originAddress,
                              }
                            : {
                                ...IVIRGARZAMA_CENTER,
                                label: ride.originAddress,
                              }
                        }
                        destination={
                          ride.destLat != null && ride.destLng != null
                            ? {
                                lat: ride.destLat,
                                lng: ride.destLng,
                                label: ride.destinationAddress,
                              }
                            : null
                        }
                        riderLocation={riderCoord}
                        riderVehicleType={rider.vehicleType}
                      />

                      {!riderCoord && (
                        <p className="rounded-lg bg-[#FDF2CC] px-3 py-2 text-[12px] font-semibold leading-snug text-[#7A5200]">
                          Entra en línea arriba para que el pasajero vea tu
                          vehículo en el mapa.
                        </p>
                      )}

                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-3 text-[12px] font-bold text-white transition-colors hover:bg-[#003B23] ${ring}`}
                      >
                        <Navigation
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        Abrir ruta en Google Maps
                      </a>

                      {onTrip ? (
                        <button
                          type="button"
                          disabled={rideBusy("finish")}
                          onClick={() => runRideAction(ride.id, "finish")}
                          className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] disabled:opacity-60 ${ring}`}
                        >
                          {rideBusy("finish") ? (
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
                          Finalizar viaje
                        </button>
                      ) : (
                        <>
                          {ride.requiresBoardingPin && (
                            <div className="rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] p-3">
                              <label
                                htmlFor={`ride-pin-${ride.id}`}
                                className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-[#004D2E]"
                              >
                                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                                PIN de abordaje (4 dígitos)
                              </label>
                              <input
                                id={`ride-pin-${ride.id}`}
                                type="text"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={4}
                                pattern="[0-9]*"
                                placeholder="••••"
                                value={pinDrafts[`r:${ride.id}`] || ""}
                                onChange={(e) => setPinDraft(`r:${ride.id}`, e.target.value)}
                                className="mt-1.5 h-12 w-full rounded-xl border border-[#CBE3D4] bg-white px-3 text-center font-mono text-xl font-black tracking-[0.4em] text-[#004D2E] outline-none focus:border-[#004D2E]"
                              />
                              <p className="mt-1.5 text-[11px] leading-snug text-[#2F5F45]">
                                Pídeselo al pasajero antes de arrancar. Confirma que es la persona que pidió el viaje.
                              </p>
                            </div>
                          )}
                          <button
                            type="button"
                            disabled={
                              rideBusy("start") ||
                              (Boolean(ride.requiresBoardingPin) &&
                                (pinDrafts[`r:${ride.id}`] || "").length !== 4)
                            }
                            onClick={() =>
                              runRideAction(
                                ride.id,
                                "start",
                                ride.requiresBoardingPin
                                  ? pinDrafts[`r:${ride.id}`] || ""
                                  : undefined
                              )
                            }
                            className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#C84B09] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#A93D06] disabled:opacity-60 ${ring}`}
                          >
                            {rideBusy("start") ? (
                              <Loader2
                                className="h-4 w-4 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Bike
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            )}
                            Recogí al pasajero · Iniciar viaje
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </>
          )}
        </div>
      )}

      {tab === "ganancias" && (
        <div className="space-y-3">
          <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A6A75]">
              Ganado esta semana
            </p>
            <p className="mt-1 font-display text-[28px] font-bold leading-none tabular-nums text-[#2A1B2C]">
              {money(weekTotal)}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#EAF3EC] px-2.5 py-1 text-[11.5px] font-bold text-[#004D2E]">
                +{money(earnings)} hoy
              </span>
              <span className="text-[12px] text-[#7A6A75]">
                {weekCount} servicio{weekCount === 1 ? "" : "s"} esta semana
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#FAF7F2] p-3">
                <p className="flex items-center gap-1.5 text-[11.5px] text-[#7A6A75]">
                  <Package className="h-3 w-3" aria-hidden="true" />
                  Delivery hoy
                </p>
                <p className="mt-0.5 text-[14px] font-bold text-[#2A1B2C]">
                  {money(orderEarnings)}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF7F2] p-3">
                <p className="flex items-center gap-1.5 text-[11.5px] text-[#7A6A75]">
                  <Bike className="h-3 w-3" aria-hidden="true" />
                  Carreras hoy
                </p>
                <p className="mt-0.5 text-[14px] font-bold text-[#2A1B2C]">
                  {money(rideEarnings)}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#FBEADF] text-[#C84B09]">
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[13px] font-bold text-[#2A1B2C]">
                    Meta de hoy
                  </p>
                  <p className="text-[11.5px] leading-snug text-[#7A6A75]">
                    {completedCount >= DAILY_GOAL
                      ? "Meta cumplida. ¡Buen trabajo!"
                      : `Te faltan ${DAILY_GOAL - completedCount} servicio${
                          DAILY_GOAL - completedCount === 1 ? "" : "s"
                        } para la meta`}
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-[#FBEADF] px-2.5 py-1 text-[11px] font-bold text-[#C84B09]">
                {Math.min(completedCount, DAILY_GOAL)}/{DAILY_GOAL}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={DAILY_GOAL}
              aria-valuenow={Math.min(completedCount, DAILY_GOAL)}
              aria-label={`Meta diaria: ${Math.min(
                completedCount,
                DAILY_GOAL
              )} de ${DAILY_GOAL} servicios`}
              className="mt-3 h-2 overflow-hidden rounded-full bg-[#F1E8DC]"
            >
              <div
                className="h-2 rounded-full bg-[#C84B09]"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((completedCount / DAILY_GOAL) * 100)
                  )}%`,
                }}
              />
            </div>
          </section>

          <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-bold text-[#2A1B2C]">
                Resumen semanal
              </h3>
              <span className="text-[11.5px] font-semibold text-[#7A6A75]">
                {weekCount} servicios
              </span>
            </div>
            <div
              role="img"
              aria-label={`Ganancias por día. ${week
                .map((day) => `${day.label}: ${money(day.amount)}`)
                .join(", ")}`}
              className="mt-4 grid h-32 grid-cols-7 items-end gap-1.5"
            >
              {week.map((day) => {
                const height =
                  day.amount > 0
                    ? Math.max(
                        12,
                        Math.round((day.amount / maxWeekAmount) * 88)
                      )
                    : 8;
                const isToday = day.key === todayKey;
                return (
                  <div
                    key={day.key}
                    className="flex flex-col items-center gap-1"
                  >
                    <span
                      className={`w-full rounded-t ${
                        isToday ? "bg-[#C84B09]" : "bg-[#004D2E]"
                      }`}
                      style={{ height: `${height}px` }}
                    />
                    <span
                      className={`text-[11px] font-semibold ${
                        isToday ? "text-[#C84B09]" : "text-[#7A6A75]"
                      }`}
                    >
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[11.5px] leading-snug text-[#7A6A75]">
              Las barras muestran lo ganado cada día. La central liquida los
              pagos al cierre.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-[#7A6A75]">
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Últimos servicios de hoy
            </h3>
            {feed.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D8CEC4] bg-white px-5 py-6 text-center">
                <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-[#FAF7F2] text-[#7A6A75]">
                  <Banknote className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="mt-2 text-[13px] font-bold text-[#2A1B2C]">
                  Aún no completaste servicios hoy
                </p>
                <p className="mt-1 text-[12px] leading-snug text-[#7A6A75]">
                  Cuando entregues un pedido o finalices una carrera, verás el
                  detalle aquí.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {feed.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#EDE4D7] bg-white px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-bold text-[#2A1B2C]">
                        {item.kind} · {item.title}
                      </p>
                      <p className="truncate text-[12px] text-[#7A6A75]">
                        {item.detail}
                      </p>
                      <p className="text-[11px] font-semibold text-[#7A6A75]">
                        Hoy {timeBolivia(item.at)}
                      </p>
                    </div>
                    <span className="shrink-0 text-[13px] font-bold text-[#004D2E]">
                      +{money(item.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "perfil" && (
        <div className="space-y-3">
          <RiderProfileCard
            token={token}
            initial={{
              name: rider.name,
              phone: rider.phone,
              status: rider.status,
              vehicleType: rider.vehicleType,
              plateNumber: rider.plateNumber,
            }}
          />

          <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
            <h3 className="flex items-center gap-2 text-[14px] font-bold text-[#2A1B2C]">
              <Navigation
                className="h-4 w-4 text-[#004D2E]"
                aria-hidden="true"
              />
              Ubicación y turno
            </h3>
            <div
              className={`mt-3 flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 ${
                gpsEnabled
                  ? "bg-[#EAF3EC] text-[#004D2E]"
                  : "bg-[#FDF2CC] text-[#7A5200]"
              }`}
            >
              <span className="text-[12.5px] font-semibold">
                {gpsEnabled ? "Compartiendo ubicación" : "GPS apagado"}
              </span>
              <span className="text-[11px] font-bold">
                {nativeGps ? "APK · segundo plano" : "Navegador"}
              </span>
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-[#7A6A75]">
              En Xiaomi, Redmi u Oppo, pon TropiGO en “Sin restricciones” de
              batería para que el GPS de fondo no se detenga.
            </p>
            <button
              type="button"
              onClick={() => setGpsEnabled((prev) => !prev)}
              className={`mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-bold transition-colors ${ring} ${
                gpsEnabled
                  ? "border border-[#EDE4D7] bg-white text-[#7A6A75] hover:bg-[#FAF7F2]"
                  : "bg-[#F5C22B] text-[#402B42] hover:bg-[#F0B914]"
              }`}
            >
              <Navigation className="h-4 w-4" aria-hidden="true" />
              {gpsEnabled ? "Salir de línea" : "Entrar en línea"}
            </button>
            {gpsNote && (
              <p
                className={`mt-2 text-[11.5px] leading-snug ${
                  gpsStatus === "error" ? "text-[#A22A1A]" : "text-[#7A6A75]"
                }`}
              >
                {gpsNote}
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
            <h3 className="text-[14px] font-bold text-[#2A1B2C]">
              Tu historial en TropiGO
            </h3>
            <div className="mt-3 grid grid-cols-3 divide-x divide-[#EDE4D7] text-center">
              <div>
                <p className="text-[18px] font-bold tabular-nums text-[#2A1B2C]">
                  {rider.totalDeliveries}
                </p>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  Deliveries
                </p>
              </div>
              <div>
                <p className="text-[18px] font-bold tabular-nums text-[#2A1B2C]">
                  {rider.totalRides}
                </p>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  Carreras
                </p>
              </div>
              <div>
                <p className="text-[18px] font-bold tabular-nums text-[#004D2E]">
                  {money(rider.earnedBalance)}
                </p>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  Acumulado
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
            <h3 className="text-[14px] font-bold text-[#2A1B2C]">Ayuda</h3>
            <a
              href={supportUrl}
              target="_blank"
              rel="noreferrer"
              className={`mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] ${ring}`}
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              Hablar con la central
            </a>
            <a
              href="/trabajadores"
              className={`mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#EDE4D7] bg-white px-4 text-[13px] font-bold text-[#402B42] transition-colors hover:bg-[#FAF7F2] ${ring}`}
            >
              Portal de trabajadores
            </a>
          </section>
        </div>
      )}

      {tab === "mapa" && (
        <PlacesDirectory
          apiBase={`/api/repartidor/acceso/${encodeURIComponent(
            token
          )}/places`}
          title="Mapa orientativo de Ivirgarzama"
          subtitle="Negocios, mercados y puntos de referencia del pueblo para llegar rápido a cada pedido."
        />
      )}

      <nav
        aria-label="Navegación del repartidor"
        className="fixed bottom-0 left-1/2 z-40 w-full max-w-2xl -translate-x-1/2 border-t border-[#EDE4D7] bg-white px-2 pb-[calc(0.5rem_+_env(safe-area-inset-bottom))] pt-2 shadow-[0_-4px_16px_rgba(64,43,66,0.06)]"
      >
        <div className="grid grid-cols-5">
          {[
            {
              id: "radar" as Tab,
              label: "Carreras",
              icon: Radar,
              badge: gpsEnabled ? offerCount : 0,
            },
            {
              id: "curso" as Tab,
              label: "En curso",
              icon: Bike,
              badge: activeCount,
            },
            {
              id: "ganancias" as Tab,
              label: "Ganancias",
              icon: Wallet,
              badge: 0,
            },
            {
              id: "mapa" as Tab,
              label: "Mapa",
              icon: MapIcon,
              badge: 0,
            },
            {
              id: "perfil" as Tab,
              label: "Perfil",
              icon: User,
              badge: 0,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={active ? "page" : undefined}
                aria-label={`${item.label}${
                  item.badge > 0 ? `, ${item.badge} pendientes` : ""
                }`}
                className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[11px] font-semibold transition-colors ${ring} ${
                  active ? "text-[#402B42]" : "text-[#7A6A75]"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${active ? "stroke-[2.5]" : ""}`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="absolute right-1.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#C84B09] px-1 text-[11px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
                {active && (
                  <span
                    className="absolute -bottom-0.5 h-0.5 w-6 rounded-full bg-[#F5C22B]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
