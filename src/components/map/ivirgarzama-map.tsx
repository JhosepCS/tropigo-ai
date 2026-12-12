"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Crosshair,
  Eye,
  EyeOff,
  Layers,
  LocateFixed,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Navigation,
  Plus,
  Search,
} from "lucide-react";
import { riderVehicleKind, type RiderVehicleKind } from "@/lib/rides/vehicle";

export const IVIRGARZAMA_CENTER = {
  lat: -17.035028123456595,
  lng: -64.86009805670489,
};

export interface MapZonePoint {
  id: string;
  name: string;
  lat: number;
  lng: number;
  category?: string;
  streets?: string;
  baseDeliveryCost?: number;
  baseRideCost?: number;
}

export interface MapCoord {
  lat: number;
  lng: number;
  label?: string;
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/** Rumbo en grados (0 = norte) desde un punto a otro, para orientar la moto. */
export function bearingDegrees(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const toDeg = (value: number) => (value * 180) / Math.PI;
  const dLon = toRad(b.lng - a.lng);
  const y = Math.sin(dLon) * Math.cos(toRad(b.lat));
  const x =
    Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
    Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function classifyRideDistance(roadKm: number): {
  type: "CORTA" | "MEDIA" | "LARGA";
  label: string;
  etaMinutes: number;
  motoFare: number;
} {
  const type = roadKm <= 1.5 ? "CORTA" : roadKm <= 2.8 ? "MEDIA" : "LARGA";
  const label =
    type === "CORTA"
      ? "Carrera Corta"
      : type === "MEDIA"
      ? "Carrera Media"
      : "Carrera Larga";
  const extraKm = Math.max(0, roadKm - 1.4);
  const motoFare = Math.max(10, Math.round(10 + extraKm * 2.5));
  const etaMinutes = Math.max(5, Math.round(4 + roadKm * 3.8));
  return { type, label, etaMinutes, motoFare };
}

function getCategoryPinEmoji(cat?: string): string {
  switch ((cat || "").toUpperCase()) {
    case "RESTAURANTE":
      return "🍽️";
    case "HOSPITAL":
      return "🏥";
    case "HOTEL":
      return "🏨";
    case "MERCADO":
      return "🛒";
    case "TIENDA":
      return "🏪";
    case "EDUCACION":
      return "🎓";
    case "TERMINAL":
      return "🚌";
    case "CALLE":
      return "🛣️";
    case "RESIDENCIAL":
      return "🏘️";
    default:
      return "📍";
  }
}

function findNearestPlaceLabel(
  lat: number,
  lng: number,
  zones: MapZonePoint[]
): string {
  if (!zones || zones.length === 0) {
    return `Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  }
  let best: MapZonePoint | null = null;
  let bestKm = Infinity;
  for (const z of zones) {
    const d = haversineKm({ lat, lng }, { lat: z.lat, lng: z.lng });
    if (d < bestKm) {
      bestKm = d;
      best = z;
    }
  }
  if (!best) return `Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  const meters = Math.round(bestKm * 1000);
  if (meters <= 45) return best.name;
  if (meters <= 450) return `Cerca de ${best.name} (~${meters} m)`;
  return `Ivirgarzama (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
}

interface IvirgarzamaInteractiveMapProps {
  mode: "single" | "route" | "tracking";
  heightClass?: string;
  zones?: MapZonePoint[];
  selectedPoint?: MapCoord | null;
  onSelectPoint?: (point: MapCoord) => void;
  origin?: MapCoord | null;
  destination?: MapCoord | null;
  riderLocation?: MapCoord | null;
  /** MOTO, TORITO_TRIMOVIL o BICICLETA: dibuja el vehículo correcto. */
  riderVehicleType?: string | null;
  onSelectOrigin?: (point: MapCoord) => void;
  onSelectDestination?: (point: MapCoord) => void;
}

export function IvirgarzamaInteractiveMap({
  mode,
  heightClass = "h-64 sm:h-72",
  zones = [],
  selectedPoint,
  onSelectPoint,
  origin,
  destination,
  riderLocation,
  riderVehicleType,
  onSelectOrigin,
  onSelectDestination,
}: IvirgarzamaInteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const tileLayerRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);
  const riderLayerRef = useRef<any>(null);
  const riderMarkerRef = useRef<any>(null);
  const riderIconHeadingRef = useRef<number | null>(null);
  const riderVehicleKindRef = useRef<RiderVehicleKind | null>(null);
  const lastFitKeyRef = useRef<string>("");
  const poiLayerRef = useRef<any>(null);
  const riderLastPointRef = useRef<{ lat: number; lng: number } | null>(null);
  const riderHeadingRef = useRef<number | null>(null);

  const [satellite, setSatellite] = useState(false);
  const [showPois, setShowPois] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [activePinMode, setActivePinMode] = useState<"origin" | "destination">("destination");
  const [placeQuery, setPlaceQuery] = useState("");
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);

  // Ruta real por calles (OSRM)
  const [routePolyline, setRoutePolyline] = useState<[number, number][] | null>(null);
  const [osrmRoadKm, setOsrmRoadKm] = useState<number | null>(null);

  const filteredZones = useMemo(() => {
    const q = placeQuery.trim().toLowerCase();
    if (!q || zones.length === 0) return [];
    return zones
      .filter(
        (z) =>
          z.name.toLowerCase().includes(q) ||
          (z.streets && z.streets.toLowerCase().includes(q)) ||
          (z.category && z.category.toLowerCase().includes(q))
      )
      .slice(0, 7);
  }, [placeQuery, zones]);

  // Calcular ruta real siguiendo las calles de Ivirgarzama con OSRM
  useEffect(() => {
    if (mode === "single" || !origin || !destination) {
      setRoutePolyline(null);
      setOsrmRoadKm(null);
      return;
    }

    const straight = haversineKm(origin, destination);
    if (straight < 0.02) {
      setRoutePolyline([
        [origin.lat, origin.lng],
        [destination.lat, destination.lng],
      ]);
      setOsrmRoadKm(0.1);
      return;
    }

    const controller = new AbortController();
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`;

    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const route = json?.routes?.[0];
        if (route?.geometry?.coordinates?.length) {
          const latLngs: [number, number][] = route.geometry.coordinates.map(
            (c: [number, number]) => [c[1], c[0]]
          );
          setRoutePolyline(latLngs);
          setOsrmRoadKm(Math.round((Number(route.distance) / 1000) * 100) / 100);
        } else {
          setRoutePolyline(null);
          setOsrmRoadKm(null);
        }
      })
      .catch(() => {
        setRoutePolyline(null);
        setOsrmRoadKm(null);
      });

    return () => controller.abort();
  }, [mode, origin?.lat, origin?.lng, destination?.lat, destination?.lng]);

  const routeMetrics = useMemo(() => {
    if (mode === "single") {
      if (!selectedPoint) return null;
      const straight = haversineKm(IVIRGARZAMA_CENTER, selectedPoint);
      const roadKm = Math.round(straight * 1.25 * 100) / 100;
      return {
        roadKm,
        isExactRoute: false,
        ...classifyRideDistance(roadKm),
      };
    }
    if (!origin || !destination) return null;
    const straight = haversineKm(origin, destination);
    const roadKm =
      osrmRoadKm != null ? osrmRoadKm : Math.round(straight * 1.25 * 100) / 100;
    return {
      roadKm,
      isExactRoute: osrmRoadKm != null,
      ...classifyRideDistance(roadKm),
    };
  }, [mode, selectedPoint, origin, destination, osrmRoadKm]);

  // Inicializar Leaflet y ResizeObserver (evita cortes dentro de modales/tabs)
  useEffect(() => {
    if (typeof window === "undefined" || !containerRef.current) return;

    if (!document.getElementById("leaflet-css-cdn")) {
      const link = document.createElement("link");
      link.id = "leaflet-css-cdn";
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    import("leaflet").then((LModule) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      const L = LModule.default || LModule;

      const initialLat =
        selectedPoint?.lat || origin?.lat || destination?.lat || IVIRGARZAMA_CENTER.lat;
      const initialLng =
        selectedPoint?.lng || origin?.lng || destination?.lng || IVIRGARZAMA_CENTER.lng;

      const map = L.map(containerRef.current, {
        center: [initialLat, initialLng],
        zoom: 16,
        zoomControl: false,
      });

      const tileUrl = satellite
        ? "https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}"
        : "https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}";

      const tileLayer = L.tileLayer(tileUrl, {
        maxZoom: 20,
        attribution: "© Google Maps · Ivirgarzama",
      }).addTo(map);

      const poiLayer = L.layerGroup().addTo(map);
      const markersLayer = L.layerGroup().addTo(map);
      const riderLayer = L.layerGroup().addTo(map);

      mapRef.current = map;
      tileLayerRef.current = tileLayer;
      poiLayerRef.current = poiLayer;
      markersLayerRef.current = markersLayer;
      riderLayerRef.current = riderLayer;
      setMapReady(true);

      // Durante zoom/arrastre el mapa mueve los marcadores por su cuenta: se
      // desactiva la transición de la moto para que no quede "flotando".
      const snapRider = () => {
        riderMarkerRef.current
          ?.getElement?.()
          ?.classList.add("tropigo-rider-marker--snap");
      };
      const releaseRider = () => {
        const el = riderMarkerRef.current?.getElement?.();
        if (!el) return;
        void el.offsetWidth;
        el.classList.remove("tropigo-rider-marker--snap");
      };
      map.on("zoomstart movestart", snapRider);
      map.on("zoomend moveend", releaseRider);

      setTimeout(() => map.invalidateSize(), 150);
      if (typeof ResizeObserver !== "undefined" && containerRef.current) {
        resizeObserver = new ResizeObserver(() => {
          mapRef.current?.invalidateSize();
        });
        resizeObserver.observe(containerRef.current);
      }
    });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        poiLayerRef.current = null;
        markersLayerRef.current = null;
        riderLayerRef.current = null;
        riderMarkerRef.current = null;
        riderIconHeadingRef.current = null;
        riderVehicleKindRef.current = null;
        lastFitKeyRef.current = "";
      }
    };
  }, []);

  // Cambiar capa Calles <-> Satélite
  useEffect(() => {
    if (!mapReady || !mapRef.current || !tileLayerRef.current) return;
    const url = satellite
      ? "https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}"
      : "https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}";
    tileLayerRef.current.setUrl(url);
  }, [satellite, mapReady]);

  // Clic en el mapa con geocodificación inversa local de Ivirgarzama
  useEffect(() => {
    if (!mapReady || !mapRef.current || mode === "tracking") return;
    const map = mapRef.current;

    const handleClick = (e: any) => {
      const { lat, lng } = e.latlng;
      const coord: MapCoord = {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        label: findNearestPlaceLabel(lat, lng, zones),
      };
      if (mode === "single") {
        onSelectPoint?.(coord);
      } else if (activePinMode === "origin") {
        onSelectOrigin?.(coord);
      } else {
        onSelectDestination?.(coord);
      }
    };

    map.on("click", handleClick);
    return () => {
      map.off("click", handleClick);
    };
  }, [mapReady, mode, activePinMode, zones, onSelectPoint, onSelectOrigin, onSelectDestination]);

  // Capa de negocios / calles reales de Google Maps en Ivirgarzama (clicables)
  useEffect(() => {
    if (!mapReady || !poiLayerRef.current) return;
    let cancelled = false;

    import("leaflet").then((LModule) => {
      if (cancelled || !poiLayerRef.current) return;
      const L = LModule.default || LModule;
      const layer = poiLayerRef.current;
      layer.clearLayers();

      if (!showPois || mode === "tracking" || zones.length === 0) return;

      for (const z of zones) {
        const icon = L.divIcon({
          className: "tropigo-poi-dot",
          html: `<div title="${z.name}" style="width:18px;height:18px;border-radius:9999px;background:#FFFFFF;border:2.5px solid #54801A;box-shadow:0 2px 5px rgba(40,1,25,0.22);display:flex;align-items:center;justify-content:center;cursor:pointer;"><span style="width:6px;height:6px;border-radius:9999px;background:#280119;"></span></div>`,
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        });

        const marker = L.marker([z.lat, z.lng], { icon }).addTo(layer);
        marker.bindTooltip(`${z.name}`, { direction: "top", offset: [0, -10] });
        marker.on("click", (ev: any) => {
          L.DomEvent.stopPropagation(ev);
          const coord: MapCoord = { lat: z.lat, lng: z.lng, label: z.name };
          if (mode === "single") {
            onSelectPoint?.(coord);
          } else if (activePinMode === "origin") {
            onSelectOrigin?.(coord);
          } else {
            onSelectDestination?.(coord);
          }
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [mapReady, showPois, mode, zones, activePinMode, onSelectPoint, onSelectOrigin, onSelectDestination]);

  // Marcadores principales (Origen, Destino, Repartidor) y ruta
  useEffect(() => {
    if (!mapReady || !mapRef.current || !markersLayerRef.current) return;
    let cancelled = false;

    import("leaflet").then((LModule) => {
      if (cancelled || !markersLayerRef.current || !mapRef.current) return;
      const L = LModule.default || LModule;
      const layer = markersLayerRef.current;
      layer.clearLayers();

      const pinSvg = (pathD: string) =>
        `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${pathD}</svg>`;
      const PIN_ICON = pinSvg('<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>');
      const ORIGIN_ICON = pinSvg('<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2" fill="currentColor"/>');
      const FLAG_ICON = pinSvg('<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/>');

      const makeIcon = (bg: string, svg: string) =>
        L.divIcon({
          className: "tropigo-map-pin",
          html: `<div style="width:34px;height:34px;border-radius:9999px;background:${bg};color:#fff;border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">${svg}</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });

      // Vehículo visto desde arriba. La moto, el torito y la bicicleta tienen
      // siluetas distintas para que el cliente reconozca lo que va a llegar.
      const RIDER_MOTO_SVG = `
        <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 48 48" fill="none">
          <rect x="21.5" y="2.5" width="5" height="12" rx="2.5" fill="#1F1720"/>
          <rect x="12" y="12" width="24" height="3" rx="1.5" fill="#402B42"/>
          <circle cx="11" cy="13.5" r="1.9" fill="#402B42"/>
          <circle cx="37" cy="13.5" r="1.9" fill="#402B42"/>
          <rect x="9" y="15.5" width="30" height="5" rx="2.5" fill="#402B42"/>
          <rect x="15" y="17.5" width="18" height="15" rx="7.5" fill="#C84B09"/>
          <circle cx="24" cy="21.5" r="6.6" fill="#F5C22B" stroke="#FFFFFF" stroke-width="1.4"/>
          <path d="M20.5 20a4 4 0 0 1 7 0" stroke="#402B42" stroke-width="1.3" stroke-linecap="round"/>
          <rect x="15" y="31" width="18" height="12.5" rx="3" fill="#F5C22B" stroke="#402B42" stroke-width="1.5"/>
          <rect x="19" y="35.2" width="10" height="2.2" rx="1.1" fill="#402B42"/>
        </svg>`;

      const RIDER_TORITO_SVG = `
        <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 48 48" fill="none">
          <rect x="21" y="3" width="6" height="8" rx="2.5" fill="#1F1720"/>
          <rect x="13" y="10" width="22" height="19" rx="6" fill="#F5C22B" stroke="#402B42" stroke-width="2"/>
          <rect x="17" y="14" width="14" height="10" rx="3" fill="#FFFFFF" opacity="0.9"/>
          <rect x="22" y="18.5" width="4" height="5" rx="1.5" fill="#C84B09"/>
          <rect x="21" y="29" width="6" height="10" rx="3" fill="#1F1720"/>
          <rect x="8" y="30" width="5" height="9" rx="2.5" fill="#1F1720"/>
          <rect x="35" y="30" width="5" height="9" rx="2.5" fill="#1F1720"/>
          <rect x="17" y="34" width="14" height="9" rx="3" fill="#C84B09" stroke="#402B42" stroke-width="1.4"/>
          <rect x="20" y="37" width="8" height="2" rx="1" fill="#F5C22B"/>
        </svg>`;

      const RIDER_BICI_SVG = `
        <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 48 48" fill="none">
          <circle cx="24" cy="35" r="7" stroke="#1F1720" stroke-width="2.6"/>
          <circle cx="24" cy="11" r="7" stroke="#1F1720" stroke-width="2.6"/>
          <path d="M24 18v10M24 28l-7 7M24 28l7 7" stroke="#C84B09" stroke-width="2.4" stroke-linecap="round"/>
          <circle cx="24" cy="24" r="5.4" fill="#F5C22B" stroke="#402B42" stroke-width="1.6"/>
          <circle cx="24" cy="24" r="2" fill="#402B42"/>
        </svg>`;

      const RIDER_VEHICLE_SVG: Record<RiderVehicleKind, string> = {
        MOTO: RIDER_MOTO_SVG,
        TORITO: RIDER_TORITO_SVG,
        BICICLETA: RIDER_BICI_SVG,
      };

      const riderKind = riderVehicleKind(riderVehicleType);
      const riderLabel =
        riderKind === "TORITO"
          ? "🛺 Torito de TropiGO"
          : riderKind === "BICICLETA"
          ? "🚲 Bicicleta de TropiGO"
          : "🛵 Moto de TropiGO";

      const makeRiderIcon = (heading: number | null, kind: RiderVehicleKind) =>
        L.divIcon({
          className: "tropigo-rider-marker",
          html:
            `<span class="tropigo-rider-pulse"></span>` +
            `<span class="tropigo-rider-badge">` +
            `<span class="tropigo-rider-rotor"${
              heading == null ? "" : ` style="transform:rotate(${Math.round(heading)}deg)"`
            }>${RIDER_VEHICLE_SVG[kind]}</span>` +
            `</span>`,
          iconSize: [50, 50],
          iconAnchor: [25, 25],
        });

      const bounds: [number, number][] = [];

      if (mode === "single" && selectedPoint) {
        const m = L.marker([selectedPoint.lat, selectedPoint.lng], {
          icon: makeIcon("#54801A", PIN_ICON),
          draggable: true,
          zIndexOffset: 500,
        }).addTo(layer);
        m.bindTooltip(selectedPoint.label || "Punto de entrega", { direction: "top" });
        m.on("dragend", () => {
          const pos = m.getLatLng();
          onSelectPoint?.({
            lat: Number(pos.lat.toFixed(6)),
            lng: Number(pos.lng.toFixed(6)),
            label: findNearestPlaceLabel(pos.lat, pos.lng, zones),
          });
        });
        bounds.push([selectedPoint.lat, selectedPoint.lng]);
      }

      if (mode !== "single") {
        if (origin) {
          const m = L.marker([origin.lat, origin.lng], {
            icon: makeIcon("#54801A", ORIGIN_ICON),
            draggable: mode === "route",
            zIndexOffset: 500,
          }).addTo(layer);
          m.bindTooltip(origin.label || "Origen", { direction: "top" });
          if (mode === "route") {
            m.on("dragend", () => {
              const pos = m.getLatLng();
              onSelectOrigin?.({
                lat: Number(pos.lat.toFixed(6)),
                lng: Number(pos.lng.toFixed(6)),
                label: findNearestPlaceLabel(pos.lat, pos.lng, zones),
              });
            });
          }
          bounds.push([origin.lat, origin.lng]);
        }

        if (destination) {
          const m = L.marker([destination.lat, destination.lng], {
            icon: makeIcon("#280119", FLAG_ICON),
            draggable: mode === "route",
            zIndexOffset: 500,
          }).addTo(layer);
          m.bindTooltip(destination.label || "Destino", { direction: "top" });
          if (mode === "route") {
            m.on("dragend", () => {
              const pos = m.getLatLng();
              onSelectDestination?.({
                lat: Number(pos.lat.toFixed(6)),
                lng: Number(pos.lng.toFixed(6)),
                label: findNearestPlaceLabel(pos.lat, pos.lng, zones),
              });
            });
          }
          bounds.push([destination.lat, destination.lng]);
        }

        // Ruta principal. En seguimiento, si el pedido no guardó el origen del
        // comercio, se traza desde el vehículo hasta el destino para que el
        // cliente siempre vea el recorrido de la moto en el mismo mapa.
        const pathStart = origin ?? riderLocation;
        if (pathStart && destination) {
          const useOsrmRoute = Boolean(
            origin && routePolyline && routePolyline.length >= 2
          );
          const pathCoords: [number, number][] = useOsrmRoute
            ? routePolyline!
            : [
                [pathStart.lat, pathStart.lng],
                [destination.lat, destination.lng],
              ];

          // Borde blanco + trazo naranja TropiGO estilo Uber/Yango
          L.polyline(pathCoords, {
            color: "#FFFFFF",
            weight: 7,
            opacity: 0.9,
          }).addTo(layer);
          L.polyline(pathCoords, {
            color: "#C84B09",
            weight: 4,
            dashArray: useOsrmRoute ? undefined : "8, 8",
            opacity: 0.95,
          }).addTo(layer);
        }

        if (riderLocation) {
          const previous = riderLastPointRef.current;
          let heading = riderHeadingRef.current;
          if (previous && haversineKm(previous, riderLocation) > 0.004) {
            heading = bearingDegrees(previous, riderLocation);
            riderHeadingRef.current = heading;
          }
          riderLastPointRef.current = {
            lat: riderLocation.lat,
            lng: riderLocation.lng,
          };

          const riderLayer = riderLayerRef.current;
          if (!riderMarkerRef.current) {
            const r = L.marker([riderLocation.lat, riderLocation.lng], {
              icon: makeRiderIcon(heading, riderKind),
              interactive: true,
              zIndexOffset: 700,
            }).addTo(riderLayer || layer);
            r.bindTooltip(riderLabel, { direction: "top" });
            r.getElement?.()?.classList.add("tropigo-rider-marker--snap");
            riderMarkerRef.current = r;
            riderIconHeadingRef.current = heading;
            riderVehicleKindRef.current = riderKind;
          } else {
            // Mantiene el mismo marcador para que el vehículo se deslice entre
            // lecturas GPS en lugar de saltar de golpe (ver CSS).
            riderMarkerRef.current.setLatLng([riderLocation.lat, riderLocation.lng]);
            if (riderVehicleKindRef.current !== riderKind) {
              riderMarkerRef.current.setIcon(makeRiderIcon(heading, riderKind));
              riderMarkerRef.current.setTooltipContent?.(riderLabel);
              riderVehicleKindRef.current = riderKind;
              riderIconHeadingRef.current = heading;
            } else if (
              heading != null &&
              (riderIconHeadingRef.current == null ||
                Math.abs(heading - riderIconHeadingRef.current) > 6)
            ) {
              riderMarkerRef.current.setIcon(makeRiderIcon(heading, riderKind));
              riderIconHeadingRef.current = heading;
            }
          }

          // El vehículo siempre entra en el encuadre junto al origen/destino.
          // El fitKey solo cambia cuando el vehículo aparece o desaparece, así
          // que el mapa no se recentra en cada lectura GPS.
          bounds.push([riderLocation.lat, riderLocation.lng]);
        } else {
          riderMarkerRef.current = null;
          riderLastPointRef.current = null;
          riderIconHeadingRef.current = null;
          riderVehicleKindRef.current = null;
          riderLayerRef.current?.clearLayers();
        }
      }

      // Encuadra solo cuando cambia el origen/destino, nunca en cada GPS:
      // así el cliente no ve el mapa brincar mientras la moto avanza.
      const fitKey = `${mode}|${origin?.lat ?? ""},${origin?.lng ?? ""}|${
        destination?.lat ?? ""
      },${destination?.lng ?? ""}|${selectedPoint?.lat ?? ""},${selectedPoint?.lng ?? ""}|${
        riderLocation ? "rider" : "no-rider"
      }`;
      if (fitKey !== lastFitKeyRef.current) {
        lastFitKeyRef.current = fitKey;
        if (bounds.length >= 2) {
          mapRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 17 });
        } else if (bounds.length === 1) {
          mapRef.current.setView(bounds[0], Math.max(16, mapRef.current.getZoom()));
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [mapReady, mode, selectedPoint, origin, destination, riderLocation, riderVehicleType, routePolyline, zones]);

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("Tu dispositivo no soporta GPS en este navegador.");
      return;
    }
    setGpsStatus("Obteniendo GPS...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const nearest = findNearestPlaceLabel(lat, lng, zones);
        const coord: MapCoord = {
          lat,
          lng,
          label: nearest.startsWith("Ivirgarzama") ? "Mi ubicación GPS actual" : nearest,
        };
        setGpsStatus(null);
        if (mode === "single") {
          onSelectPoint?.(coord);
        } else if (activePinMode === "origin" || !origin) {
          onSelectOrigin?.(coord);
        } else {
          onSelectDestination?.(coord);
        }
        mapRef.current?.setView([coord.lat, coord.lng], 17);
      },
      () => {
        setGpsStatus("Activa el permiso de ubicación o toca el mapa.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleRecenter = () => {
    mapRef.current?.setView([IVIRGARZAMA_CENTER.lat, IVIRGARZAMA_CENTER.lng], 16);
  };

  const handleZoomIn = () => {
    mapRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut();
  };

  const toggleExpand = () => {
    setIsExpanded((prev) => !prev);
    setTimeout(() => mapRef.current?.invalidateSize(), 180);
  };

  const handlePickZone = (z: MapZonePoint) => {
    const coord: MapCoord = { lat: z.lat, lng: z.lng, label: z.name };
    if (mode === "single") {
      onSelectPoint?.(coord);
    } else if (activePinMode === "origin") {
      onSelectOrigin?.(coord);
    } else {
      onSelectDestination?.(coord);
    }
    setPlaceQuery("");
    mapRef.current?.setView([z.lat, z.lng], 17);
  };

  return (
    <div
      className={
        isExpanded
          ? "fixed inset-0 z-[9999] flex flex-col gap-2.5 bg-[#F6F2E7] p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          : "space-y-2"
      }
    >
      {isExpanded && (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#280119] px-3.5 py-2.5 text-white shadow-sm">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="h-4 w-4 text-[#FFCB3D] shrink-0" />
            <span className="truncate text-xs font-extrabold">
              Mapa de Ivirgarzama · Toca para fijar ubicación
            </span>
          </div>
          <button
            type="button"
            onClick={toggleExpand}
            className="inline-flex items-center gap-1 rounded-full bg-[#54801A] px-3 py-1.5 text-[11px] font-black text-white shrink-0"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Confirmar
          </button>
        </div>
      )}

      {mode !== "tracking" && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {mode === "route" && (
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white p-1 border border-[#E6D9C8]">
              <button
                type="button"
                onClick={() => setActivePinMode("origin")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-extrabold transition-all ${
                  activePinMode === "origin"
                    ? "bg-[#54801A] text-white shadow-xs"
                    : "text-[#280119]"
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-current" />
                Fijar Origen
              </button>
              <button
                type="button"
                onClick={() => setActivePinMode("destination")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-extrabold transition-all ${
                  activePinMode === "destination"
                    ? "bg-[#280119] text-white shadow-xs"
                    : "text-[#280119]"
                }`}
              >
                <MapPin className="h-3 w-3" />
                Fijar Destino
              </button>
            </div>
          )}

          {zones.length > 0 && (
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#786673] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={placeQuery}
                onChange={(e) => setPlaceQuery(e.target.value)}
                placeholder={
                  mode === "single"
                    ? "Buscar negocio, calle o barrio en Ivirgarzama..."
                    : activePinMode === "origin"
                    ? "Buscar lugar de partida en Ivirgarzama..."
                    : "Buscar destino, restaurante o tienda..."
                }
                className="w-full rounded-xl border border-[#E6D9C8] bg-white pl-8 pr-3 py-2 text-xs font-medium text-[#280119] outline-none focus:border-[#54801A]"
              />
              {filteredZones.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-[1000] mt-1 max-h-48 overflow-y-auto rounded-xl border border-[#E6D9C8] bg-white shadow-lg">
                  {filteredZones.map((z) => (
                    <button
                      key={z.id}
                      type="button"
                      onClick={() => handlePickZone(z)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs hover:bg-[#F6F2E7]"
                    >
                      <span className="flex items-center gap-1.5 truncate font-bold text-[#280119]">
                        <MapPin className="h-3.5 w-3.5 text-[#54801A] shrink-0" />
                        <span className="truncate">{z.name}</span>
                      </span>
                      <span className="shrink-0 text-[10px] font-semibold text-[#786673]">
                        {z.streets || "Ivirgarzama"}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleUseGps}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#54801A] px-3.5 py-2 text-[11px] font-extrabold text-white shadow-xs hover:bg-[#466B15] shrink-0"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            Mi GPS
          </button>
        </div>
      )}

      {gpsStatus && (
        <p className="text-[11px] font-semibold text-[#C84B09]">{gpsStatus}</p>
      )}

      <div
        className={`relative w-full overflow-hidden rounded-2xl border border-[#E6D9C8] bg-[#F6F2E7] shadow-sm ${
          isExpanded ? "flex-1 min-h-0" : heightClass
        }`}
      >
        <div ref={containerRef} className="h-full w-full z-0" />

        {/* Controles superiores flotantes + pantalla completa */}
        <div className="absolute right-2.5 top-2.5 z-[400] flex flex-col items-end gap-1.5">
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={toggleExpand}
              className="inline-flex items-center gap-1 rounded-full bg-[#280119] px-3 py-1.5 text-[10px] font-extrabold text-white shadow"
            >
              {isExpanded ? (
                <>
                  <Minimize2 className="w-3 h-3 text-[#FFCB3D]" />
                  Reducir
                </>
              ) : (
                <>
                  <Maximize2 className="w-3 h-3 text-[#FFCB3D]" />
                  Ampliar mapa
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSatellite((s) => !s)}
              className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1.5 text-[10px] font-extrabold text-[#280119] shadow border border-[#E6D9C8]"
            >
              <Layers className="w-3 h-3 text-[#54801A]" />
              {satellite ? "Calles" : "Satélite"}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {mode !== "tracking" && zones.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPois((s) => !s)}
                className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-extrabold text-[#280119] shadow border border-[#E6D9C8]"
              >
                {showPois ? (
                  <Eye className="w-3 h-3 text-[#54801A]" />
                ) : (
                  <EyeOff className="w-3 h-3 text-[#786673]" />
                )}
                Lugares ({zones.length})
              </button>
            )}
            <button
              type="button"
              onClick={handleRecenter}
              title="Centrar en Plaza Principal"
              className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#280119] shadow border border-[#E6D9C8]"
            >
              <Crosshair className="w-3 h-3 text-[#54801A]" />
              Centro
            </button>
          </div>

          {/* Botones táctiles grandes de Zoom para móvil */}
          <div className="mt-1 flex flex-col overflow-hidden rounded-xl border border-[#E6D9C8] bg-white/95 shadow-md">
            <button
              type="button"
              onClick={handleZoomIn}
              aria-label="Acercar mapa"
              className="flex h-10 w-10 items-center justify-center border-b border-[#E6D9C8] text-[#280119] active:bg-[#F6F2E7]"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              aria-label="Alejar mapa"
              className="flex h-10 w-10 items-center justify-center text-[#280119] active:bg-[#F6F2E7]"
            >
              <Minus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tarjeta flotante de distancia real y tipo de carrera */}
        {routeMetrics && (
          <div className="absolute bottom-2.5 left-2.5 right-2.5 z-[400] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6D9C8] bg-white/95 px-3 py-2 shadow-md backdrop-blur-sm">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F6F2E7] text-[#54801A]">
                {mode === "single" ? (
                  <MapPin className="w-3.5 h-3.5" />
                ) : (
                  <Navigation className="w-3.5 h-3.5" />
                )}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-black uppercase tracking-wider text-[#280119]">
                  {routeMetrics.label} · {routeMetrics.roadKm.toFixed(2)} km
                  {routeMetrics.isExactRoute ? " (por calles)" : ""}
                </p>
                <p className="truncate text-[10px] font-semibold text-[#786673]">
                  Tiempo est.: ~{routeMetrics.etaMinutes} min · Mínimo 10.00 Bs.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#54801A] px-2.5 py-1 text-[11px] font-black text-white shrink-0">
              ~{routeMetrics.motoFare.toFixed(2)} Bs.
            </span>
          </div>
        )}
      </div>

      {mode !== "tracking" && !isExpanded && (
        <p className="text-[10px] text-[#786673]">
          Usa <strong className="text-[#280119]">Ampliar mapa</strong> o los botones <strong className="text-[#280119]">+ / -</strong> en pantalla pequeña para acercar y tocar cualquier punto exacto.
        </p>
      )}
    </div>
  );
}
