"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Banknote,
  Bike,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  History,
  Loader2,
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

type Tab = "radar" | "curso" | "ganancias" | "perfil";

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
                ? `🛵 Nuevo pedido ${incomingOrders[0].orderNumber}. Toca "Aceptar pedido" para tomarlo.`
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

  const runAction = async (orderId: string, action: string) => {
    setBusy(`${orderId}:${action}`);
    setError(null);
    try {
      const res = await fetch(`/api/repartidor/acceso/${token}/action`, {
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
    action: "accept" | "start" | "finish"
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
          body: JSON.stringify({ rideId, action }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "No se pudo actualizar la carrera.");
        return;
      }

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
  const firstName = rider.name.split(" ")[0] || rider.name;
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

  return (
    <div className="space-y-4 pb-28">
      <section className="overflow-hidden rounded-3xl bg-[#402B42] text-white shadow-sm">
        <div className="flex items-center justify-between gap-3 px-4 pt-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F5C22B] text-sm font-black text-[#402B42]">
              {initials(rider.name)}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-black leading-tight">
                TropiGO Driver
              </h1>
              <p className="truncate text-[10px] text-[#DEC4E0]">
                {firstName} · {vehicleLabel(rider.vehicleType)} ·{" "}
                {rider.plateNumber || "Sin placa"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setGpsEnabled((prev) => !prev)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-black uppercase tracking-wide transition ${
              gpsEnabled
                ? "bg-[#004D2E] text-white"
                : "bg-white/10 text-[#F2E6F3] ring-1 ring-white/15"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                gpsEnabled ? "animate-pulse bg-emerald-300" : "bg-white/40"
              }`}
            />
            {gpsEnabled ? "En línea" : "Fuera de línea"}
          </button>
        </div>

        <div className="mt-3 grid grid-cols-3 divide-x divide-white/10 border-t border-white/10">
          <div className="px-3 py-3 text-center">
            <p className="text-lg font-black tabular-nums">{money(earnings)}</p>
            <p className="text-[9px] font-bold uppercase tracking-wide text-[#DEC4E0]">
              Hoy
            </p>
          </div>
          <div className="px-3 py-3 text-center">
            <p className="text-lg font-black tabular-nums">{completedCount}</p>
            <p className="text-[9px] font-bold uppercase tracking-wide text-[#DEC4E0]">
              Servicios
            </p>
          </div>
          <div className="px-3 py-3 text-center">
            <p className="flex items-center justify-center gap-1 text-lg font-black tabular-nums">
              {rider.rating.toFixed(1)}
              <Star className="h-3.5 w-3.5 fill-[#F5C22B] text-[#F5C22B]" />
            </p>
            <p className="text-[9px] font-bold uppercase tracking-wide text-[#DEC4E0]">
              Calificación
            </p>
          </div>
        </div>

        <div className="px-4 pb-4 pt-3">
          <button
            type="button"
            onClick={() => setGpsEnabled((prev) => !prev)}
            className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black transition ${
              gpsEnabled
                ? "bg-white/10 text-[#F2E6F3] ring-1 ring-white/15"
                : "bg-[#F5C22B] text-[#402B42] hover:bg-[#FFD34F]"
            }`}
          >
            <Navigation className="h-4 w-4" />
            {gpsEnabled
              ? "Compartiendo ubicación · toca para salir"
              : nativeGps
              ? "Entrar en línea (GPS en segundo plano)"
              : "Entrar en línea y compartir GPS"}
          </button>
          <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-[#DEC4E0]">
            <span>
              {gpsEnabled
                ? "Tu vehículo se ve en el mapa del cliente"
                : "Entra en línea para recibir servicios"}
            </span>
            <span
              className={`inline-flex items-center gap-1 font-bold ${
                liveStatus === "live" ? "text-emerald-300" : "text-amber-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  liveStatus === "live" ? "bg-emerald-300" : "bg-amber-300"
                }`}
              />
              {liveStatus === "live" ? "En vivo" : "Reconectando…"}
            </span>
          </div>
          {gpsNote && (
            <p
              className={`mt-2 text-[11px] ${
                gpsStatus === "error" ? "text-red-200" : "text-[#F2E6F3]"
              }`}
            >
              {gpsNote}
            </p>
          )}
          {!nativeGps && !gpsEnabled && (
            <p className="mt-1 text-center text-[10px] text-[#DEC4E0]">
              Instala la APK de TropiGO para seguir compartiendo con la pantalla
              apagada.
            </p>
          )}
        </div>
      </section>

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

      {tab === "radar" && (
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-[#1E1620]">
                Carreras disponibles
                {gpsEnabled && offerCount > 0 ? ` (${offerCount})` : ""}
              </h2>
              <p className="text-[10px] font-semibold text-[#52434E]">
                Auto-radar activo · cada 10 s
              </p>
            </div>
            <button
              type="button"
              onClick={toggleSound}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 py-2 text-[10px] font-black transition ${
                soundOn
                  ? "bg-[#004D2E] text-white"
                  : "border border-[#E0CBE2] bg-white text-[#573B59]"
              }`}
            >
              {soundOn ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              {soundOn ? "Sonido activo" : "Activar sonido"}
            </button>
          </div>

          {activeCount > 0 && (
            <button
              type="button"
              onClick={() => setTab("curso")}
              className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[#F5C22B] bg-[#FFF8DF] px-3 py-3 text-left"
            >
              <span className="flex items-center gap-2 text-xs font-bold text-[#7A5B00]">
                <Bike className="h-4 w-4" />
                Tienes {activeCount} servicio{activeCount === 1 ? "" : "s"} en
                curso
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-black text-[#7A5B00]">
                Ver
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
          )}

          {!gpsEnabled ? (
            <div className="rounded-3xl border border-dashed border-[#E0CBE2] bg-white p-8 text-center">
              <Radar className="mx-auto h-8 w-8 text-[#DEC4E0]" />
              <p className="mt-2 text-sm font-black text-[#402B42]">
                Entra en línea para ver carreras
              </p>
              <p className="mx-auto mt-1 max-w-xs text-xs text-[#52434E]">
                Con el GPS activo recibes ofertas de pasajeros y tu vehículo se
                muestra en el mapa del cliente.
              </p>
              <button
                type="button"
                onClick={() => setGpsEnabled(true)}
                className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#F5C22B] px-5 py-3 text-sm font-black text-[#402B42]"
              >
                <Navigation className="h-4 w-4" />
                Entrar en línea
              </button>
            </div>
          ) : offerCount === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#E0CBE2] bg-white p-8 text-center">
              <Radar className="mx-auto h-8 w-8 animate-pulse text-[#004D2E]" />
              <p className="mt-2 text-sm font-black text-[#402B42]">
                Radar activo
              </p>
              <p className="mx-auto mt-1 max-w-xs text-xs text-[#52434E]">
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
                  className="overflow-hidden rounded-2xl border-2 border-[#C84B09] bg-[#FDF6EC] p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#C84B09] px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-white">
                        Viaje {vehicleLabel(ride.vehicleType)}
                      </span>
                      <span className="rounded-full bg-white px-2 py-1 text-[10px] font-bold text-[#52434E]">
                        {paymentLabel(ride.paymentMethod, ride.paymentStatus)}
                      </span>
                      {from != null && (
                        <span className="text-[10px] font-bold text-[#573B59]">
                          a {from.toFixed(1)} km
                        </span>
                      )}
                    </div>
                    <p className="shrink-0 text-lg font-black tabular-nums text-[#004D2E]">
                      {money(ride.fareAmount)}
                    </p>
                  </div>

                  <div className="mt-3 space-y-2">
                    <div className="flex items-start gap-2">
                      <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#004D2E]" />
                      <div className="min-w-0">
                        <p className="text-[9px] font-black uppercase tracking-wide text-[#786673]">
                          Recoger en
                        </p>
                        <p className="text-sm font-black leading-snug text-[#1E1620]">
                          {ride.originAddress}
                        </p>
                      </div>
                    </div>
                    <div className="ml-1 h-3 border-l-2 border-dashed border-[#D8C7B6]" />
                    <div className="flex items-start gap-2">
                      <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#C84B09]" />
                      <div className="min-w-0">
                        <p className="text-[9px] font-black uppercase tracking-wide text-[#786673]">
                          Llevar a
                        </p>
                        <p className="text-sm font-black leading-snug text-[#1E1620]">
                          {ride.destinationAddress}
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="mt-2 text-[10px] font-semibold text-[#52434E]">
                    Pasajero: {ride.passengerName}
                  </p>
                  {ride.passengerNotes && (
                    <p className="mt-2 rounded-xl bg-white px-3 py-2 text-[10px] font-semibold text-[#7A5B00]">
                      Nota: {ride.passengerNotes}
                    </p>
                  )}

                  <div className="mt-3 grid grid-cols-12 gap-2">
                    <button
                      type="button"
                      onClick={() => rejectRide(ride.id)}
                      className="col-span-4 min-h-12 rounded-xl border border-[#E0CBE2] bg-white px-3 py-2 text-xs font-black text-[#52434E]"
                    >
                      Omitir
                    </button>
                    <button
                      type="button"
                      disabled={acceptBusy}
                      onClick={() => runRideAction(ride.id, "accept")}
                      className="col-span-8 inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-3 py-2 text-sm font-black text-white transition hover:bg-[#0A5A37] disabled:opacity-60"
                    >
                      {acceptBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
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
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black uppercase tracking-wider text-[#52434E]">
              Servicios en curso ({activeCount})
            </h2>
            <span
              className={`text-[10px] font-bold ${
                liveStatus === "live" ? "text-[#573B59]" : "text-amber-700"
              }`}
            >
              {liveStatus === "live" ? "En vivo · cada 10 s" : "Reconectando…"}
            </span>
          </div>

      {orders.length === 0 && visibleRides.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#E0CBE2] bg-white p-8 text-center">
          <Bike className="mx-auto h-8 w-8 text-[#DEC4E0]" />
          <p className="mt-2 text-sm font-black text-[#402B42]">
            Sin servicios en curso
          </p>
          <p className="mx-auto mt-1 max-w-xs text-xs text-[#52434E]">
            Cuando la central te asigne un pedido o tomes una carrera, aparecerá
            aquí con el paso a seguir.
          </p>
          <button
            type="button"
            onClick={() => setTab("radar")}
            className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#402B42] px-5 py-3 text-sm font-black text-white"
          >
            <Radar className="h-4 w-4" />
            Ver carreras disponibles
          </button>
        </div>
      ) : (
        <>
          {orders.map((order) => {
          const accepted = Boolean(order.riderAcceptedAt);
          const arrived = Boolean(order.riderArrivedAt);
          const enCamino = order.status === "EN_CAMINO";
          const paid = order.paymentStatus === "PAGADO_VERIFICADO";
          const busyKey = (action: string) => busy === `${order.id}:${action}`;
          const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `${order.deliveryAddressText}, ${rider.cityName}, Bolivia`
          )}`;

          return (
            <article
              key={order.id}
              className="overflow-hidden rounded-3xl border border-[#E0CBE2] bg-white shadow-sm"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#E6D9C8] bg-[#FBF7F1] px-4 py-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wide text-[#573B59]">
                    Pedido
                  </p>
                  <p className="text-sm font-black text-[#402B42]">{order.orderNumber}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${
                    enCamino
                      ? "bg-blue-100 text-blue-800"
                      : accepted
                      ? "bg-amber-100 text-amber-800"
                      : "bg-[#402B42] text-white"
                  }`}
                >
                  {enCamino ? "En camino" : accepted ? "En recojo" : "Nueva"}
                </span>
              </div>

              <div className="space-y-3 px-4 py-4 text-xs">
                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FBF7F1] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-[10px] font-black uppercase text-[#52434E]">
                      <Store className="h-3 w-3 text-[#573B59]" />
                      Recoger en
                    </span>
                    {order.merchantPhone && (
                      <a
                        href={`tel:${order.merchantPhone}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-[#402B42]"
                      >
                        <Phone className="h-3 w-3" />
                        Llamar
                      </a>
                    )}
                  </div>
                  <p className="mt-1 text-sm font-black text-[#1E1620]">{order.merchantName}</p>
                  <p className="text-[11px] text-[#52434E]">
                    {order.merchantAddress || "Ivirgarzama"}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E0CBE2] bg-[#F4ECF5]/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-[10px] font-black uppercase text-[#52434E]">
                      <MapPin className="h-3 w-3 text-[#573B59]" />
                      Entregar a
                    </span>
                    {order.customerPhone && (
                      <a
                        href={`tel:${order.customerPhone}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-[#402B42]"
                      >
                        <Phone className="h-3 w-3" />
                        Llamar
                      </a>
                    )}
                  </div>
                  <p className="mt-1 text-sm font-black text-[#1E1620]">{order.customerName}</p>
                  <p className="text-[11px] font-semibold text-[#402B42]">
                    {order.deliveryAddressText}
                  </p>
                  {order.referencePoint && (
                    <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800">
                      Ref: {order.referencePoint}
                    </p>
                  )}
                </div>

                {order.items.length > 0 && (
                  <div className="rounded-2xl border border-[#E6D9C8] p-3">
                    <p className="flex items-center gap-1 text-[10px] font-black uppercase text-[#52434E]">
                      <Package className="h-3 w-3 text-[#573B59]" />
                      Paquete
                    </p>
                    <ul className="mt-1 space-y-0.5">
                      {order.items.map((item, index) => (
                        <li key={index} className="flex justify-between gap-2 text-[11px] text-[#1E1620]">
                          <span className="font-semibold">
                            {item.quantity}x {item.name}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex items-center justify-between rounded-2xl bg-[#402B42] px-3 py-2.5 text-white">
                  <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-[#DEC4E0]">
                    <Wallet className="h-3.5 w-3.5" />
                    {paid
                      ? "Pago verificado"
                      : order.paymentMethod === "EFECTIVO"
                      ? "Cobrar al entregar"
                      : "Cobro pendiente"}
                  </span>
                  <span className="text-sm font-black">
                    {paid ? "Pagado" : money(order.totalAmount)}
                  </span>
                </div>

                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FBF7F1] p-3">
                  <p className="flex items-center gap-1 text-[10px] font-black uppercase text-[#52434E]">
                    <Clock3 className="h-3 w-3 text-[#573B59]" />
                    Estado de la entrega
                  </p>
                  <div className="mt-2 flex items-center gap-1">
                    {["Asignada", "Aceptada", "En local", "En camino", "Entregado"].map(
                      (label, index) => {
                        const current = enCamino ? 3 : arrived ? 2 : accepted ? 1 : 0;
                        const done = index < current;
                        const active = index === current;
                        return (
                          <div key={label} className="flex-1">
                            <div
                              className={`h-1.5 rounded-full ${
                                done || active ? "bg-[#004D2E]" : "bg-[#E0CBE2]"
                              }`}
                            />
                            <p
                              className={`mt-1 truncate text-center text-[8px] font-bold uppercase ${
                                active
                                  ? "text-[#004D2E]"
                                  : done
                                  ? "text-[#573B59]"
                                  : "text-[#A08B9E]"
                              }`}
                            >
                              {label}
                            </p>
                          </div>
                        );
                      }
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMapId(openMapId === order.id ? null : order.id)
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E0CBE2] bg-white px-3 py-2.5 text-[11px] font-bold text-[#402B42] transition hover:bg-[#FBF7F1]"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {openMapId === order.id ? "Ocultar mapa" : "Mapa y estado"}
                    {openMapId === order.id ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-3 py-2.5 text-[11px] font-bold text-white transition hover:bg-[#0A5A37]"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Abrir en Google Maps
                  </a>
                </div>

                {openMapId === order.id && (
                  <div className="space-y-2">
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
                      <p className="rounded-xl bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-800">
                        Entra en línea arriba para que el cliente vea tu vehículo
                        en el mapa.
                      </p>
                    )}
                    {order.customerLatitude == null && (
                      <p className="rounded-xl bg-[#F4ECF5] px-3 py-2 text-[10px] font-semibold text-[#573B59]">
                        El cliente no dejó GPS exacto. Usa “Abrir en Google Maps” con la
                        dirección y su referencia.
                      </p>
                    )}
                  </div>
                )}

                <span className="flex items-center justify-center gap-1.5 rounded-xl bg-[#FBF7F1] px-3 py-2 text-[10px] font-bold text-[#52434E]">
                  <Wallet className="h-3.5 w-3.5" />
                  Envío para el repartidor: {money(order.deliveryFee)}
                </span>

                {!accepted && (
                  <button
                    type="button"
                    disabled={busyKey("accept")}
                    onClick={() => runAction(order.id, "accept")}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#402B42] px-4 py-3.5 text-sm font-black text-white transition hover:bg-[#4A2C54] disabled:opacity-60"
                  >
                    {busyKey("accept") ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Aceptar pedido
                  </button>
                )}

                {accepted && !arrived && (
                  <button
                    type="button"
                    disabled={busyKey("arrived")}
                    onClick={() => runAction(order.id, "arrived")}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3.5 text-sm font-black text-white transition hover:bg-amber-600 disabled:opacity-60"
                  >
                    {busyKey("arrived") ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Store className="h-4 w-4" />
                    )}
                    🟡 Estoy en el local
                  </button>
                )}

                {accepted && arrived && !enCamino && (
                  <button
                    type="button"
                    disabled={busyKey("pickup")}
                    onClick={() => runAction(order.id, "pickup")}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-black text-white transition hover:bg-blue-700 disabled:opacity-60"
                  >
                    {busyKey("pickup") ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Bike className="h-4 w-4" />
                    )}
                    🔵 Recogí el pedido — En camino
                  </button>
                )}

                {enCamino && (
                  <button
                    type="button"
                    disabled={busyKey("delivered")}
                    onClick={() => runAction(order.id, "delivered")}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3.5 text-sm font-black text-white transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {busyKey("delivered") ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    🟢 Entregado al cliente
                  </button>
                )}
              </div>
            </article>
          );
        })}

        {visibleRides.length > 0 && (
          <div className="flex items-center justify-between pt-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#52434E]">
              Carreras en curso ({visibleRides.length})
            </h3>
            <span className="rounded-full bg-[#F5C22B] px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-[#402B42]">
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
              className="overflow-hidden rounded-3xl border border-[#E0CBE2] bg-white shadow-sm"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#E6D9C8] bg-[#FBF7F1] px-4 py-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wide text-[#573B59]">
                    Carrera de pasajero
                  </p>
                  <p className="text-sm font-black text-[#402B42]">
                    {ride.tripNumber}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${
                    onTrip
                      ? "bg-blue-100 text-blue-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {onTrip ? "En viaje" : "Asignada"}
                </span>
              </div>

              <div className="space-y-3 px-4 py-4 text-xs">
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E6D9C8] bg-[#FBF7F1] p-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase text-[#52434E]">
                      Pasajero
                    </p>
                    <p className="mt-0.5 truncate text-sm font-black text-[#1E1620]">
                      {ride.passengerName}
                    </p>
                    <p className="text-[10px] font-semibold text-[#573B59]">
                      {ride.vehicleType === "TORITO_TRIMOVIL" ||
                      String(ride.vehicleType).toUpperCase().includes("TORITO")
                        ? "Torito / Trimóvil"
                        : "Moto"}
                    </p>
                  </div>
                  {ride.passengerPhone && (
                    <a
                      href={`tel:${ride.passengerPhone}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[10px] font-bold text-[#402B42]"
                    >
                      <Phone className="h-3 w-3" />
                      Llamar
                    </a>
                  )}
                </div>

                <div className="space-y-2 rounded-2xl border border-[#E0CBE2] p-3">
                  <div className="flex items-start gap-2">
                    <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#004D2E]" />
                    <div className="min-w-0">
                      <p className="text-[9px] font-black uppercase tracking-wide text-[#786673]">
                        Recoger en
                      </p>
                      <p className="text-[11px] font-bold text-[#1E1620]">
                        {ride.originAddress}
                      </p>
                    </div>
                  </div>
                  <div className="ml-1 h-3 border-l-2 border-dashed border-[#E0CBE2]" />
                  <div className="flex items-start gap-2">
                    <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#C84B09]" />
                    <div className="min-w-0">
                      <p className="text-[9px] font-black uppercase tracking-wide text-[#786673]">
                        Llevar a
                      </p>
                      <p className="text-[11px] font-bold text-[#1E1620]">
                        {ride.destinationAddress}
                      </p>
                    </div>
                  </div>
                </div>

                {ride.passengerNotes && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-800">
                    Nota: {ride.passengerNotes}
                  </p>
                )}

                <div className="flex items-center justify-between rounded-2xl bg-[#402B42] px-3 py-2.5 text-white">
                  <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-[#DEC4E0]">
                    <Wallet className="h-3.5 w-3.5" />
                    {ride.paymentStatus === "PAGADO_VERIFICADO"
                      ? "Pago verificado"
                      : "Cobrar al pasajero"}
                  </span>
                  <span className="text-sm font-black">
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
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-800">
                    Entra en línea arriba para que el pasajero vea tu vehículo
                    en el mapa.
                  </p>
                )}

                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-3 py-2.5 text-[11px] font-bold text-white transition hover:bg-[#0A5A37]"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Abrir ruta en Google Maps
                </a>

                {onTrip ? (
                  <button
                    type="button"
                    disabled={rideBusy("finish")}
                    onClick={() => runRideAction(ride.id, "finish")}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3.5 text-sm font-black text-white transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {rideBusy("finish") ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Finalizar viaje
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={rideBusy("start")}
                    onClick={() => runRideAction(ride.id, "start")}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-black text-white transition hover:bg-blue-700 disabled:opacity-60"
                  >
                    {rideBusy("start") ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Bike className="h-4 w-4" />
                    )}
                    Recogí al pasajero · Iniciar viaje
                  </button>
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
          <section className="rounded-3xl bg-[#402B42] p-5 text-white shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#DEC4E0]">
              Ganado esta semana
            </p>
            <p className="mt-1 text-3xl font-black tabular-nums">
              {money(weekTotal)}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#004D2E] px-2.5 py-1 text-[10px] font-black">
                +{money(earnings)} hoy
              </span>
              <span className="text-[10px] text-[#DEC4E0]">
                {weekCount} servicio{weekCount === 1 ? "" : "s"} esta semana
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-white/10 p-3">
                <p className="flex items-center gap-1 text-[10px] text-[#DEC4E0]">
                  <Package className="h-3 w-3" />
                  Delivery hoy
                </p>
                <p className="mt-1 text-sm font-black">{money(orderEarnings)}</p>
              </div>
              <div className="rounded-2xl bg-white/10 p-3">
                <p className="flex items-center gap-1 text-[10px] text-[#DEC4E0]">
                  <Bike className="h-3 w-3" />
                  Carreras hoy
                </p>
                <p className="mt-1 text-sm font-black">{money(rideEarnings)}</p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#FFEAD8] text-[#C84B09]">
                  <Trophy className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-black text-[#1E1620]">
                    Meta de hoy
                  </p>
                  <p className="text-[10px] text-[#52434E]">
                    {completedCount >= DAILY_GOAL
                      ? "Meta cumplida. ¡Buen trabajo!"
                      : `Te faltan ${DAILY_GOAL - completedCount} servicio${
                          DAILY_GOAL - completedCount === 1 ? "" : "s"
                        } para la meta`}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-[#C84B09] px-2.5 py-1 text-[10px] font-black text-white">
                {Math.min(completedCount, DAILY_GOAL)}/{DAILY_GOAL}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-10 gap-1">
              {Array.from({ length: DAILY_GOAL }).map((_, index) => (
                <span
                  key={index}
                  className={`h-2.5 rounded-full ${
                    index < completedCount ? "bg-[#C84B09]" : "bg-[#EFE0CB]"
                  }`}
                />
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#1E1620]">
                Resumen semanal
              </h3>
              <span className="text-[10px] font-bold text-[#786673]">
                {weekCount} servicios
              </span>
            </div>
            <div className="mt-4 grid h-32 grid-cols-7 items-end gap-1.5">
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
                    title={`${day.label}: ${money(day.amount)}`}
                  >
                    <span
                      className={`w-full rounded-t ${
                        isToday ? "bg-[#C84B09]" : "bg-[#004D56]"
                      }`}
                      style={{ height: `${height}px` }}
                    />
                    <span
                      className={`text-[9px] font-bold ${
                        isToday ? "text-[#C84B09]" : "text-[#786673]"
                      }`}
                    >
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[9px] text-[#786673]">
              Las barras muestran lo ganado cada día. La central liquida los
              pagos al cierre.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-[#52434E]">
              <History className="h-3.5 w-3.5" />
              Últimos servicios de hoy
            </h3>
            {feed.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E0CBE2] bg-white p-6 text-center">
                <Banknote className="mx-auto h-7 w-7 text-[#DEC4E0]" />
                <p className="mt-2 text-xs font-bold text-[#402B42]">
                  Aún no completaste servicios hoy
                </p>
                <p className="mt-1 text-[10px] text-[#52434E]">
                  Cuando entregues un pedido o finalices una carrera, verás el
                  detalle aquí.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {feed.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-[#E6D9C8] bg-white px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-black text-[#1E1620]">
                        {item.kind} · {item.title}
                      </p>
                      <p className="truncate text-[10px] text-[#52434E]">
                        {item.detail}
                      </p>
                      <p className="text-[9px] font-semibold text-[#786673]">
                        Hoy {timeBolivia(item.at)}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-black text-[#004D2E]">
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

          <section className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
            <h3 className="flex items-center gap-2 text-sm font-black text-[#1E1620]">
              <Navigation className="h-4 w-4 text-[#004D2E]" />
              Ubicación y turno
            </h3>
            <div
              className={`mt-3 flex items-center justify-between gap-2 rounded-xl px-3 py-2 ${
                gpsEnabled
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-[#FBF7F1] text-[#7A5B00]"
              }`}
            >
              <span className="text-xs font-bold">
                {gpsEnabled ? "Compartiendo ubicación" : "GPS apagado"}
              </span>
              <span className="text-[10px] font-black">
                {nativeGps ? "APK · segundo plano" : "Navegador"}
              </span>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-[#52434E]">
              En Xiaomi, Redmi u Oppo, pon TropiGO en “Sin restricciones” de
              batería para que el GPS de fondo no se detenga.
            </p>
            <button
              type="button"
              onClick={() => setGpsEnabled((prev) => !prev)}
              className={`mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black ${
                gpsEnabled
                  ? "border border-[#E0CBE2] bg-white text-[#52434E]"
                  : "bg-[#F5C22B] text-[#402B42]"
              }`}
            >
              <Navigation className="h-4 w-4" />
              {gpsEnabled ? "Salir de línea" : "Entrar en línea"}
            </button>
            {gpsNote && (
              <p
                className={`mt-2 text-[10px] ${
                  gpsStatus === "error" ? "text-red-600" : "text-[#52434E]"
                }`}
              >
                {gpsNote}
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
            <h3 className="text-sm font-black text-[#1E1620]">
              Tu historial en TropiGO
            </h3>
            <div className="mt-3 grid grid-cols-3 divide-x divide-[#EFE0CB] text-center">
              <div>
                <p className="text-lg font-black tabular-nums text-[#402B42]">
                  {rider.totalDeliveries}
                </p>
                <p className="text-[9px] font-bold uppercase text-[#786673]">
                  Deliveries
                </p>
              </div>
              <div>
                <p className="text-lg font-black tabular-nums text-[#402B42]">
                  {rider.totalRides}
                </p>
                <p className="text-[9px] font-bold uppercase text-[#786673]">
                  Carreras
                </p>
              </div>
              <div>
                <p className="text-lg font-black tabular-nums text-[#004D2E]">
                  {money(rider.earnedBalance)}
                </p>
                <p className="text-[9px] font-bold uppercase text-[#786673]">
                  Acumulado
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
            <h3 className="text-sm font-black text-[#1E1620]">Ayuda</h3>
            <a
              href={supportUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 py-3 text-sm font-black text-white"
            >
              <Phone className="h-4 w-4" />
              Hablar con la central
            </a>
            <a
              href="/trabajadores"
              className="mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#E0CBE2] bg-white px-4 py-3 text-sm font-bold text-[#52434E]"
            >
              Portal de trabajadores
            </a>
          </section>
        </div>
      )}

      <nav
        aria-label="Navegación del repartidor"
        className="fixed bottom-0 left-1/2 z-40 w-full max-w-2xl -translate-x-1/2 border-t border-[#E6D9C8] bg-white/95 px-2 pb-[calc(0.5rem_+_env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_24px_rgba(64,43,66,0.08)] backdrop-blur"
      >
        <div className="grid grid-cols-4">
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
                className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-bold transition ${
                  active ? "text-[#402B42]" : "text-[#786673]"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.5]" : ""}`} />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="absolute right-1.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#C84B09] px-1 text-[9px] font-black text-white">
                    {item.badge}
                  </span>
                )}
                {active && (
                  <span className="absolute -bottom-0.5 h-0.5 w-6 rounded-full bg-[#F5C22B]" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
