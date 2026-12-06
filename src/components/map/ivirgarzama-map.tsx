"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Crosshair,
  Eye,
  EyeOff,
  Layers,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
} from "lucide-react";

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
  onSelectOrigin,
  onSelectDestination,
}: IvirgarzamaInteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const tileLayerRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);
  const poiLayerRef = useRef<any>(null);

  const [satellite, setSatellite] = useState(false);
  const [showPois, setShowPois] = useState(true);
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
        zoomControl: true,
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

      mapRef.current = map;
      tileLayerRef.current = tileLayer;
      poiLayerRef.current = poiLayer;
      markersLayerRef.current = markersLayer;
      setMapReady(true);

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
        const emoji = getCategoryPinEmoji(z.category);
        const icon = L.divIcon({
          className: "tropigo-poi-dot",
          html: `<div title="${z.name}" style="width:22px;height:22px;border-radius:9999px;background:rgba(255,255,255,0.92);border:1.5px solid #402B42;box-shadow:0 2px 5px rgba(0,0,0,0.2);display:flex;align-items:center;justify-content:center;font-size:11px;cursor:pointer;">${emoji}</div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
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

      const makeIcon = (bg: string, emoji: string) =>
        L.divIcon({
          className: "tropigo-map-pin",
          html: `<div style="width:34px;height:34px;border-radius:9999px;background:${bg};color:#fff;border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;font-size:16px;">${emoji}</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });

      const bounds: [number, number][] = [];

      if (mode === "single" && selectedPoint) {
        const m = L.marker([selectedPoint.lat, selectedPoint.lng], {
          icon: makeIcon("#C84B09", "📍"),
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
            icon: makeIcon("#004D2E", "🟢"),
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
            icon: makeIcon("#C84B09", "🏁"),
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

        if (origin && destination) {
          const pathCoords: [number, number][] =
            routePolyline && routePolyline.length >= 2
              ? routePolyline
              : [
                  [origin.lat, origin.lng],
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
            dashArray: routePolyline ? undefined : "8, 8",
            opacity: 0.95,
          }).addTo(layer);
        }

        if (riderLocation) {
          const r = L.marker([riderLocation.lat, riderLocation.lng], {
            icon: makeIcon("#402B42", "🛵"),
            zIndexOffset: 600,
          }).addTo(layer);
          r.bindTooltip("Repartidor / Conductor en camino", { direction: "top" });
          bounds.push([riderLocation.lat, riderLocation.lng]);
        }
      }

      if (bounds.length >= 2) {
        mapRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 17 });
      } else if (bounds.length === 1) {
        mapRef.current.setView(bounds[0], Math.max(16, mapRef.current.getZoom()));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [mapReady, mode, selectedPoint, origin, destination, riderLocation, routePolyline, zones]);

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
    <div className="space-y-2">
      {mode !== "tracking" && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {mode === "route" && (
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F4ECF5] p-1">
              <button
                type="button"
                onClick={() => setActivePinMode("origin")}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-black transition-all ${
                  activePinMode === "origin"
                    ? "bg-[#004D2E] text-white shadow-xs"
                    : "text-[#402B42]"
                }`}
              >
                🟢 Fijar Origen
              </button>
              <button
                type="button"
                onClick={() => setActivePinMode("destination")}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-black transition-all ${
                  activePinMode === "destination"
                    ? "bg-[#C84B09] text-white shadow-xs"
                    : "text-[#402B42]"
                }`}
              >
                🏁 Fijar Destino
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
                className="w-full rounded-xl border border-[#E6D9C8] bg-white pl-8 pr-3 py-1.5 text-xs font-medium text-[#1E1620] outline-none focus:border-[#402B42]"
              />
              {filteredZones.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-[1000] mt-1 max-h-44 overflow-y-auto rounded-xl border border-[#E6D9C8] bg-white shadow-lg">
                  {filteredZones.map((z) => (
                    <button
                      key={z.id}
                      type="button"
                      onClick={() => handlePickZone(z)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-[#FDF6EC]"
                    >
                      <span className="truncate font-bold text-[#1E1620]">
                        {getCategoryPinEmoji(z.category)} {z.name}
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
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-3 py-1.5 text-[11px] font-black text-white shadow-xs hover:bg-[#003824] shrink-0"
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
        className={`relative w-full overflow-hidden rounded-2xl border border-[#E6D9C8] bg-[#EFE4D6] shadow-sm ${heightClass}`}
      >
        <div ref={containerRef} className="h-full w-full z-0" />

        {/* Controles superiores flotantes */}
        <div className="absolute right-3 top-3 z-[400] flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1.5">
            {mode !== "tracking" && zones.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPois((s) => !s)}
                className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-black text-[#1E1620] shadow border border-[#E6D9C8]"
              >
                {showPois ? (
                  <Eye className="w-3 h-3 text-[#004D2E]" />
                ) : (
                  <EyeOff className="w-3 h-3 text-[#786673]" />
                )}
                Lugares ({zones.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setSatellite((s) => !s)}
              className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-black text-[#1E1620] shadow border border-[#E6D9C8]"
            >
              <Layers className="w-3 h-3 text-[#402B42]" />
              {satellite ? "Calles" : "Satélite"}
            </button>
          </div>
          <button
            type="button"
            onClick={handleRecenter}
            title="Centrar en Plaza Principal"
            className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#402B42] shadow border border-[#E6D9C8]"
          >
            <Crosshair className="w-3 h-3" />
            Centro
          </button>
        </div>

        {/* Tarjeta flotante de distancia real y tipo de carrera */}
        {routeMetrics && (
          <div className="absolute bottom-3 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6D9C8] bg-white/95 px-3 py-2 shadow-md backdrop-blur-sm">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F4ECF5] text-[#402B42]">
                {mode === "single" ? (
                  <MapPin className="w-3.5 h-3.5" />
                ) : (
                  <Navigation className="w-3.5 h-3.5" />
                )}
              </span>
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#402B42]">
                  {routeMetrics.label} · {routeMetrics.roadKm.toFixed(2)} km
                  {routeMetrics.isExactRoute ? " (por calles)" : ""}
                </p>
                <p className="text-[10px] font-semibold text-[#786673]">
                  Tiempo est.: ~{routeMetrics.etaMinutes} min · Mínimo 10.00 Bs.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#C84B09] px-2.5 py-1 text-[11px] font-black text-white">
              ~{routeMetrics.motoFare.toFixed(2)} Bs.
            </span>
          </div>
        )}
      </div>

      {mode !== "tracking" && (
        <p className="text-[10px] text-[#786673]">
          Toca cualquier calle, ícono de negocio o arrastra el pin para fijar tu punto exacto en Ivirgarzama.
        </p>
      )}
    </div>
  );
}
