"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LeafletMouseEvent, Map as LeafletMap, TileLayer } from "leaflet";
import {
  ArrowLeft,
  Check,
  Crosshair,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  IVIRGARZAMA_CENTER,
  haversineKm,
  type MapCoord,
  type MapZonePoint,
} from "./ivirgarzama-map";

type LeafletNamespace = typeof import("leaflet");

function unwrapLeaflet(loaded: LeafletNamespace): LeafletNamespace {
  const maybeDefault = loaded as LeafletNamespace & {
    default?: LeafletNamespace;
  };
  return maybeDefault.default ?? loaded;
}

const RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2";

/** Mismo límite que el mapa general: ~30 km a la redonda de la plaza. */
const MAX_GPS_DISTANCE_KM = 30;

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Etiqueta de referencia según el punto central del mapa, igual que el mapa
 * orientativo: nombre exacto si está a ≤45 m, "Cerca de…" hasta 450 m y
 * coordenadas si está más lejos.
 */
function nearestPlaceLabel(
  lat: number,
  lng: number,
  zones: MapZonePoint[]
): string {
  if (!zones || zones.length === 0) {
    return `Ivirgarzama (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  }
  let best: MapZonePoint | null = null;
  let bestKm = Infinity;
  for (const zone of zones) {
    const km = haversineKm({ lat, lng }, { lat: zone.lat, lng: zone.lng });
    if (km < bestKm) {
      bestKm = km;
      best = zone;
    }
  }
  if (!best) return `Ivirgarzama (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  const meters = Math.round(bestKm * 1000);
  if (meters <= 45) return best.name;
  if (meters <= 450) return `Cerca de ${best.name} (~${meters} m)`;
  return `Ivirgarzama (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
}

type FrequentDestination = {
  id: string;
  /** Texto corto del chip. */
  label: string;
  /** Dirección completa que se guarda en el pedido. */
  address: string;
  lat: number;
  lng: number;
};

const FREQUENT_DESTINATION_DEFS: Array<{
  id: string;
  label: string;
  address: string;
  zoneAliases: string[];
  fallbackLat: number;
  fallbackLng: number;
}> = [
  {
    id: "plaza",
    label: "Plaza Principal",
    address: "Plaza Principal de Ivirgarzama",
    // La app usa el centro de Ivirgarzama como plaza principal.
    zoneAliases: [],
    fallbackLat: IVIRGARZAMA_CENTER.lat,
    fallbackLng: IVIRGARZAMA_CENTER.lng,
  },
  {
    id: "mercado-central",
    label: "Mercado Central",
    address: "Mercado Central de Ivirgarzama",
    zoneAliases: ["mercado central"],
    fallbackLat: -17.0346,
    fallbackLng: -64.8581,
  },
  {
    id: "hospital",
    label: "Hospital",
    address: "Hospital de Ivirgarzama",
    zoneAliases: ["hospital central de ivirgarzama", "hospital ivirgarzama"],
    fallbackLat: -17.0332893,
    fallbackLng: -64.8621681,
  },
  {
    id: "terminal",
    label: "Terminal",
    address: "Terminal de Buses de Ivirgarzama",
    zoneAliases: [
      "terminal de ivirgarzama",
      "terminal de buses de ivirgarzama",
    ],
    fallbackLat: -17.0464902,
    fallbackLng: -64.8596039,
  },
  {
    id: "mercado-campesino",
    label: "Mercado Campesino",
    address: "Mercado Campesino de Ivirgarzama",
    zoneAliases: ["mercado campesino 2 de junio"],
    fallbackLat: -17.0382,
    fallbackLng: -64.8595,
  },
];

function buildFrequentDestinations(
  zones: MapZonePoint[]
): FrequentDestination[] {
  return FREQUENT_DESTINATION_DEFS.map((def) => {
    let match: MapZonePoint | undefined;
    for (const alias of def.zoneAliases) {
      match = zones.find((zone) => normalizeText(zone.name) === alias);
      if (match) break;
    }
    return {
      id: def.id,
      label: def.label,
      address: def.address,
      lat: match?.lat ?? def.fallbackLat,
      lng: match?.lng ?? def.fallbackLng,
    };
  });
}

function searchZones(query: string, zones: MapZonePoint[]): MapZonePoint[] {
  const needle = normalizeText(query);
  if (!needle) return [];
  const ranked: Array<{ zone: MapZonePoint; rank: number; name: string }> = [];
  for (const zone of zones) {
    const name = normalizeText(zone.name);
    const streets = normalizeText(zone.streets || "");
    const category = normalizeText(zone.category || "");
    if (
      !name.includes(needle) &&
      !streets.includes(needle) &&
      !category.includes(needle)
    ) {
      continue;
    }
    const rank = name.startsWith(needle)
      ? 3
      : name.split(/\s+/).some((word) => word.startsWith(needle))
      ? 2
      : 1;
    ranked.push({ zone, rank, name });
  }
  ranked.sort(
    (a, b) =>
      b.rank - a.rank ||
      a.name.length - b.name.length ||
      a.name.localeCompare(b.name)
  );
  return ranked.slice(0, 8).map((item) => item.zone);
}

export interface CustomerLocationPickerProps {
  initialAddress: string;
  initialCoord: MapCoord | null;
  zones: MapZonePoint[];
  /** Etiqueta de tarifa (ej. "Bs 10.00") ya calculada para el punto elegido. */
  getDeliveryFeeLabel: (coord: { lat: number; lng: number }) => string;
  onClose: () => void;
  onConfirm: (selection: { address: string; coord: MapCoord }) => void;
}

/**
 * Selector de ubicación de entrega estilo Google Maps: el mapa ocupa la
 * pantalla, un pin fijo marca el centro y la tarjeta inferior permite editar
 * la dirección, buscar zonas o usar puntos frecuentes.
 */
export function CustomerLocationPicker({
  initialAddress,
  initialCoord,
  zones,
  getDeliveryFeeLabel,
  onClose,
  onConfirm,
}: CustomerLocationPickerProps) {
  const startCoord: MapCoord = initialCoord ?? {
    lat: IVIRGARZAMA_CENTER.lat,
    lng: IVIRGARZAMA_CENTER.lng,
    label: "Plaza Principal de Ivirgarzama",
  };
  const initialStartCoordRef = useRef(startCoord);
  const [selected, setSelected] = useState<MapCoord>(() => ({
    lat: Number(startCoord.lat.toFixed(6)),
    lng: Number(startCoord.lng.toFixed(6)),
    label:
      startCoord.label ||
      nearestPlaceLabel(startCoord.lat, startCoord.lng, zones),
  }));
  const [address, setAddress] = useState(
    initialAddress.trim() || startCoord.label || "Plaza Principal de Ivirgarzama"
  );
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [gpsState, setGpsState] = useState<"idle" | "locating">("idle");
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [tilesError, setTilesError] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const tileLayerRef = useRef<TileLayer | null>(null);
  const selectedRef = useRef<MapCoord>(selected);
  const zonesRef = useRef(zones);
  // Solo una dirección escrita a mano se conserva al mover el mapa; si se
  // elige un punto frecuente o zona, el texto se actualiza con el pin.
  const manualAddressRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const addressRef = useRef(address);

  zonesRef.current = zones;
  onCloseRef.current = onClose;
  addressRef.current = address;

  const applyCoord = useCallback(
    (lat: number, lng: number, overrideAddress?: string) => {
      const roundedLat = Number(lat.toFixed(6));
      const roundedLng = Number(lng.toFixed(6));
      const label = nearestPlaceLabel(roundedLat, roundedLng, zonesRef.current);
      const next: MapCoord = {
        lat: roundedLat,
        lng: roundedLng,
        label: overrideAddress ?? label,
      };
      selectedRef.current = next;
      setSelected(next);
      if (overrideAddress) {
        manualAddressRef.current = false;
        setAddress(overrideAddress);
      } else if (!manualAddressRef.current) {
        setAddress(label);
      }
    },
    []
  );
  const applyCoordRef = useRef(applyCoord);
  applyCoordRef.current = applyCoord;

  // Bloqueo de scroll del fondo + Escape para cerrar.
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", handleKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Inicializar Leaflet con el pin fijo en el centro del mapa.
  useEffect(() => {
    if (typeof window === "undefined" || !containerRef.current) return;
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    let resizeTimer: number | null = null;

    import("leaflet").then((loaded) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      const L = unwrapLeaflet(loaded);
      const start = initialStartCoordRef.current;
      const map = L.map(containerRef.current, {
        center: [start.lat, start.lng],
        zoom: 16,
        zoomControl: false,
        attributionControl: false,
      });

      let anyTileLoaded = false;
      let consecutiveErrors = 0;
      const tileLayer = L.tileLayer(
        "https://mt1.google.com/vt/lyrs=m&hl=es&x={x}&y={y}&z={z}",
        {
          maxZoom: 20,
          updateWhenIdle: true,
          keepBuffer: 1,
          attribution: "© Google Maps",
        }
      );
      tileLayer.on("tileload", () => {
        anyTileLoaded = true;
        consecutiveErrors = 0;
        setTilesError(false);
      });
      tileLayer.on("tileerror", () => {
        if (anyTileLoaded) return;
        consecutiveErrors += 1;
        if (consecutiveErrors >= 2) setTilesError(true);
      });
      tileLayer.addTo(map);

      map.on("moveend", () => {
        const center = map.getCenter();
        const current = selectedRef.current;
        if (
          haversineKm(
            { lat: center.lat, lng: center.lng },
            { lat: current.lat, lng: current.lng }
          ) < 0.0005
        ) {
          return;
        }
        applyCoordRef.current(center.lat, center.lng);
      });
      map.on("click", (event: LeafletMouseEvent) => {
        setSearchOpen(false);
        setGpsMessage(null);
        map.panTo(event.latlng);
      });
      map.on("dragstart", () => setSearchOpen(false));

      mapRef.current = map;
      tileLayerRef.current = tileLayer;
      setMapReady(true);
      resizeTimer = window.setTimeout(() => map.invalidateSize(), 120);
      if (
        typeof ResizeObserver !== "undefined" &&
        containerRef.current
      ) {
        observer = new ResizeObserver(() => mapRef.current?.invalidateSize());
        observer.observe(containerRef.current);
      }
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      if (resizeTimer) window.clearTimeout(resizeTimer);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      tileLayerRef.current = null;
    };
  }, []);

  const frequentDestinations = useMemo(
    () => buildFrequentDestinations(zones),
    [zones]
  );
  const searchResults = useMemo(
    () => searchZones(query, zones),
    [query, zones]
  );

  const moveTo = useCallback(
    (lat: number, lng: number, overrideAddress?: string) => {
      const roundedLat = Number(lat.toFixed(6));
      const roundedLng = Number(lng.toFixed(6));
      selectedRef.current = {
        lat: roundedLat,
        lng: roundedLng,
      };
      if (mapRef.current) {
        mapRef.current.setView(
          [roundedLat, roundedLng],
          Math.max(mapRef.current.getZoom(), 17),
          { animate: false }
        );
      }
      applyCoordRef.current(roundedLat, roundedLng, overrideAddress);
    },
    []
  );

  const handlePickSearch = (zone: MapZonePoint) => {
    moveTo(zone.lat, zone.lng, zone.name);
    setQuery("");
    setSearchOpen(false);
    setGpsMessage(null);
  };

  const handlePickFrequent = (destination: FrequentDestination) => {
    moveTo(destination.lat, destination.lng, destination.address);
    setSearchOpen(false);
    setGpsMessage(null);
  };

  const handleUseGps = () => {
    if (gpsState === "locating") return;
    if (
      typeof navigator === "undefined" ||
      !navigator.geolocation
    ) {
      setGpsMessage("Este dispositivo no permite usar GPS en el navegador.");
      return;
    }
    setGpsState("locating");
    setGpsMessage(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsState("idle");
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        if (
          haversineKm(IVIRGARZAMA_CENTER, { lat, lng }) >
          MAX_GPS_DISTANCE_KM
        ) {
          setGpsMessage(
            "Tu GPS está lejos de Ivirgarzama. Mueve el mapa para fijar tu punto."
          );
          return;
        }
        const label = nearestPlaceLabel(lat, lng, zonesRef.current);
        const gpsAddress = label.startsWith("Ivirgarzama")
          ? "Mi ubicación actual"
          : label;
        if (mapRef.current) {
          mapRef.current.setView([lat, lng], 17, { animate: false });
        }
        if (manualAddressRef.current && addressRef.current.trim()) {
          applyCoordRef.current(lat, lng);
        } else {
          applyCoordRef.current(lat, lng, gpsAddress);
          manualAddressRef.current = false;
        }
      },
      () => {
        setGpsState("idle");
        setGpsMessage(
          "No se pudo obtener tu ubicación. Activa el permiso de GPS o mueve el mapa."
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const handleAddressChange = (value: string) => {
    manualAddressRef.current = true;
    setAddress(value);
  };

  const handleConfirm = () => {
    const fallback = selected.label?.trim() || "Plaza Principal de Ivirgarzama";
    const finalAddress = address.trim() || fallback;
    const coord: MapCoord = {
      lat: selected.lat,
      lng: selected.lng,
      label: finalAddress,
    };
    onConfirm({ address: finalAddress, coord });
  };

  const retryTiles = () => {
    setTilesError(false);
    tileLayerRef.current?.redraw();
  };

  const feeLabel = getDeliveryFeeLabel({
    lat: selected.lat,
    lng: selected.lng,
  });
  const helperText =
    address.trim() && address.trim() !== selected.label
      ? `Referencia: ${selected.label}`
      : "Mueve el mapa o toca un punto para ajustar el pin.";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-location-title"
      className="fixed inset-0 z-[60] flex items-stretch justify-center bg-black/55 sm:items-center sm:p-4"
    >
      <h2 id="customer-location-title" className="sr-only">
        Elegir ubicación de entrega
      </h2>
      <div className="relative flex h-[100dvh] w-full max-w-lg flex-col overflow-hidden bg-[#EDE4D7] sm:h-[min(90dvh,780px)] sm:rounded-3xl sm:border sm:border-[#EDE4D7]">
        <div
          ref={containerRef}
          role="application"
          aria-label="Mapa de Ivirgarzama para elegir tu ubicación de entrega. Arrastra el mapa para mover el pin."
          className="absolute inset-0 z-0 h-full w-full"
        />

        {!mapReady && (
          <div className="pointer-events-none absolute inset-0 z-[450] flex items-center justify-center bg-[#FAF7F2]">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#EDE4D7] bg-white px-3.5 py-2 text-[12px] font-semibold text-[#7A6A75]">
              <Loader2
                className="h-4 w-4 animate-spin text-[#004D2E]"
                aria-hidden="true"
              />
              Cargando mapa…
            </span>
          </div>
        )}

        {/* Pin fijo: la punta coincide con el centro exacto del mapa. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 -translate-y-full"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <svg
            width="42"
            height="50"
            viewBox="0 0 42 50"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            style={{ filter: "drop-shadow(0 3px 4px rgba(42,27,44,0.35))" }}
          >
            <path
              d="M21 2C10.5 2 2 10.4 2 20.8 2 34 21 49 21 49s19-15 19-28.2C40 10.4 31.5 2 21 2Z"
              fill="#C84B09"
              stroke="#FFFFFF"
              strokeWidth="3"
            />
            <circle cx="21" cy="20" r="7" fill="#FFFFFF" />
          </svg>
        </div>

        {/* Barra superior: volver + buscador */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[600] flex items-start gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={onClose}
            aria-label="Volver sin cambiar la ubicación"
            className={`pointer-events-auto grid h-12 w-12 shrink-0 place-items-center rounded-full border border-[#EDE4D7] bg-white text-[#2A1B2C] ${RING}`}
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="pointer-events-auto relative min-w-0 flex-1">
            <div className="flex min-h-12 items-center gap-2 rounded-full border border-[#EDE4D7] bg-white px-3.5">
              <Search
                className="h-4 w-4 shrink-0 text-[#7A6A75]"
                aria-hidden="true"
              />
              <label htmlFor="customer-location-search" className="sr-only">
                Buscar calle, zona o negocio
              </label>
              <input
                id="customer-location-search"
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                placeholder="Buscar calle, zona o negocio"
                autoComplete="off"
                enterKeyHint="search"
                className="h-11 min-w-0 flex-1 bg-transparent text-[13.5px] font-semibold text-[#2A1B2C] outline-none placeholder:font-medium placeholder:text-[#9A8C95]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setSearchOpen(false);
                  }}
                  aria-label="Borrar búsqueda"
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#7A6A75] hover:bg-[#FAF7F2] ${RING}`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {searchOpen && query.trim() && (
              <div
                role="listbox"
                aria-label="Resultados de búsqueda"
                className="absolute inset-x-0 top-full z-[700] mt-1.5 max-h-64 overflow-y-auto rounded-2xl border border-[#EDE4D7] bg-white py-1"
              >
                {searchResults.length > 0 ? (
                  searchResults.map((zone) => (
                    <button
                      key={zone.id}
                      type="button"
                      role="option"
                      aria-selected={false}
                      onClick={() => handlePickSearch(zone)}
                      className={`flex min-h-12 w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-[#FAF7F2] ${RING}`}
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#FAF7F2] text-[#004D2E]">
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[12.5px] font-bold text-[#2A1B2C]">
                          {zone.name}
                        </span>
                        {(zone.streets || zone.category) && (
                          <span className="block truncate text-[11px] text-[#7A6A75]">
                            {[zone.streets, zone.category]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        )}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-2.5 text-[12px] leading-snug text-[#7A6A75]">
                    Sin coincidencias. Mueve el mapa para fijar tu punto.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Avisos del mapa (GPS / sin conexión) debajo del buscador */}
        {(gpsMessage || tilesError) && (
          <div className="pointer-events-none absolute inset-x-3 top-[calc(72px+env(safe-area-inset-top))] z-[560] flex flex-col items-center gap-1.5">
            {gpsMessage && (
              <p
                role="status"
                className="pointer-events-auto max-w-[92%] rounded-xl border border-[#F3C9BF] bg-[#FDF0EC] px-3 py-2 text-center text-[11.5px] font-semibold leading-snug text-[#A22A1A]"
              >
                {gpsMessage}
              </p>
            )}
            {tilesError && (
              <div className="pointer-events-auto flex max-w-[92%] items-center gap-2 rounded-xl border border-[#EDE4D7] bg-white px-3 py-2 text-[11.5px] font-semibold text-[#52434E]">
                <span>Mapa sin conexión.</span>
                <button
                  type="button"
                  onClick={retryTiles}
                  className={`shrink-0 rounded-lg px-2 py-1 text-[11.5px] font-bold text-[#004D2E] ${RING}`}
                >
                  Reintentar
                </button>
              </div>
            )}
          </div>
        )}

        {/* Controles laterales: GPS y zoom */}
        <div className="pointer-events-none absolute right-3 top-[calc(72px+env(safe-area-inset-top))] z-[550] flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={handleUseGps}
            disabled={gpsState === "locating"}
            aria-label="Usar mi ubicación actual"
            title="Usar mi ubicación actual"
            className={`pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-[#EDE4D7] bg-white text-[#004D2E] disabled:opacity-60 ${RING}`}
          >
            {gpsState === "locating" ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <LocateFixed className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
          <div className="pointer-events-auto flex flex-col overflow-hidden rounded-full border border-[#EDE4D7] bg-white">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              aria-label="Acercar mapa"
              className={`grid h-11 w-11 place-items-center border-b border-[#EDE4D7] text-[#2A1B2C] active:bg-[#FAF7F2] ${RING}`}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              aria-label="Alejar mapa"
              className={`grid h-11 w-11 place-items-center text-[#2A1B2C] active:bg-[#FAF7F2] ${RING}`}
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Tarjeta inferior con dirección, frecuentes y confirmación */}
        <div className="absolute inset-x-2 bottom-2 z-[600] rounded-2xl border border-[#EDE4D7] bg-white p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:inset-x-3 sm:bottom-3">
          <label
            htmlFor="customer-location-address"
            className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#7A6A75]"
          >
            Dirección de entrega
          </label>
          <div className="mt-1 flex min-h-11 items-center gap-2 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 focus-within:border-[#004D2E] focus-within:bg-white">
            <MapPin
              className="h-4 w-4 shrink-0 text-[#004D2E]"
              aria-hidden="true"
            />
            <input
              id="customer-location-address"
              type="text"
              value={address}
              onChange={(event) => handleAddressChange(event.target.value)}
              placeholder="Ej: Av. Mortensen, portón verde"
              autoComplete="street-address"
              enterKeyHint="done"
              className="h-11 min-w-0 flex-1 bg-transparent text-[13px] font-semibold text-[#2A1B2C] outline-none placeholder:font-medium placeholder:text-[#9A8C95]"
            />
          </div>
          <div className="mt-1 flex items-start justify-between gap-2 text-[11px] leading-snug text-[#7A6A75]">
            <span className="flex min-w-0 items-start gap-1" aria-live="polite">
              <Crosshair
                className="mt-[2px] h-3 w-3 shrink-0 text-[#004D2E]"
                aria-hidden="true"
              />
              <span className="truncate">{helperText}</span>
            </span>
            <span className="shrink-0 font-medium text-[#9A8C95]">
              © Google Maps
            </span>
          </div>

          <div className="no-scrollbar -mx-1 mt-2.5 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5">
            <span className="shrink-0 pr-0.5 text-[11px] font-bold uppercase tracking-wide text-[#7A6A75]">
              Frecuentes
            </span>
            {frequentDestinations.map((destination) => (
              <button
                key={destination.id}
                type="button"
                onClick={() => handlePickFrequent(destination)}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-[#EDE4D7] bg-[#FAF7F2] px-3 text-[12px] font-semibold text-[#2A1B2C] transition-colors hover:bg-[#EAF3EC] active:bg-[#EAF3EC] ${RING}`}
              >
                <MapPin
                  className="h-3.5 w-3.5 shrink-0 text-[#004D2E]"
                  aria-hidden="true"
                />
                {destination.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            className={`mt-3 flex min-h-[52px] w-full items-center justify-between gap-2 rounded-2xl bg-[#004D2E] px-3.5 text-white transition-colors hover:bg-[#003B23] ${RING}`}
          >
            <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-bold">
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              Confirmar ubicación
            </span>
            <span className="flex shrink-0 items-baseline gap-1.5 whitespace-nowrap">
              <span className="hidden text-[11px] font-semibold uppercase tracking-wide text-white/80 min-[360px]:inline">
                Envío
              </span>
              <span className="text-[15px] font-black">{feeLabel}</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
