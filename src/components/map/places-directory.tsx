"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LayerGroup, Map as LeafletMap, Marker } from "leaflet";
import {
  BadgeCheck,
  Clock3,
  Crosshair,
  ExternalLink,
  List as ListIcon,
  Loader2,
  MapPin,
  Maximize2,
  MessageCircle,
  Minimize2,
  Minus,
  Navigation,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import {
  DAY_LABELS,
  MAP_PLACE_CATEGORY_META,
  MAP_PLACE_SOURCE_LABELS,
  WEEK_ORDER,
  distanceKm,
  getMapPlaceOpenStatus,
  mapsDirectionsHref,
  meaningfulDescription,
  telHref,
  whatsappHref,
  type MapPlaceCategory,
  type MapPlaceDTO,
} from "@/lib/map/places";
import { IVIRGARZAMA_CENTER } from "./ivirgarzama-map";
import { PlaceLogo, PLACE_CATEGORY_BG } from "./place-logo";
import { PlaceFormSheet } from "./place-form-sheet";

type LeafletNamespace = typeof import("leaflet");
type FormState = { mode: "create" } | { mode: "edit"; place: MapPlaceDTO };

const RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2";
const PRIMARY_BUTTON =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] disabled:opacity-60";
const SECONDARY_BUTTON =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#EDE4D7] bg-white px-4 text-[13px] font-bold text-[#2A1B2C] transition-colors hover:bg-[#FAF7F2] disabled:opacity-60";

const CATEGORY_ORDER: MapPlaceCategory[] = [
  "MERCADO",
  "TIENDA",
  "RESTAURANTE",
  "HOSPITAL",
  "HOTEL",
  "EDUCACION",
  "TERMINAL",
  "RESIDENCIAL",
  "CALLE",
  "GENERAL",
];

const LIST_PAGE_SIZE = 40;

function unwrapLeaflet(loaded: LeafletNamespace): LeafletNamespace {
  const maybeDefault = loaded as LeafletNamespace & {
    default?: LeafletNamespace;
  };
  return maybeDefault.default ?? loaded;
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeCssUrl(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/"/g, "%22")
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29")
    .replace(/[\r\n]+/g, "");
}

function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  return `${km.toFixed(1)} km`;
}

function boliviaDay(date: Date): number {
  return new Date(date.getTime() - 4 * 60 * 60 * 1000).getUTCDay();
}

function placeCategoryMeta(category: MapPlaceCategory) {
  return MAP_PLACE_CATEGORY_META[category] ?? MAP_PLACE_CATEGORY_META.GENERAL;
}

/**
 * Marcador circular con el logo real del negocio (o el emoji de su
 * categoría si no tiene logo). El logo va como background-image para que,
 * si el enlace falla, el emoji de abajo siga visible sin íconos roto.
 */
function buildMarkerHtml(
  place: MapPlaceDTO,
  selected: boolean,
  size: number
): string {
  const meta = placeCategoryMeta(place.category);
  const bg = PLACE_CATEGORY_BG[place.category] ?? "#FAF7F2";
  const border = selected
    ? "#C84B09"
    : place.isVerified
    ? "#004D2E"
    : "#FFFFFF";
  const shadow = selected
    ? "0 0 0 4px rgba(200,75,9,0.28), 0 4px 12px rgba(42,27,44,0.38)"
    : "0 2px 7px rgba(42,27,44,0.3)";
  const dimmed = place.isActive
    ? ""
    : "filter:grayscale(0.9);opacity:0.72;";
  const logo = place.logoUrl
    ? `<span style="position:absolute;inset:0;border-radius:9999px;background-image:url('${escapeHtml(
        escapeCssUrl(place.logoUrl)
      )}');background-position:center;background-size:cover;background-repeat:no-repeat;"></span>`
    : "";
  const emojiSize = Math.round(size * 0.52);
  return `<div data-place-id="${escapeHtml(
    place.id
  )}" style="position:relative;display:flex;width:${size}px;height:${size}px;align-items:center;justify-content:center;overflow:hidden;border-radius:9999px;border:2.5px solid ${border};background:${bg};box-shadow:${shadow};${dimmed}"><span style="font-size:${emojiSize}px;line-height:1;" aria-hidden="true">${meta.emoji}</span>${logo}</div>`;
}

function markerIcon(
  L: LeafletNamespace,
  place: MapPlaceDTO,
  selected: boolean
) {
  const size = selected ? 42 : 32;
  return L.divIcon({
    className: "tropigo-place-marker",
    html: buildMarkerHtml(place, selected, size),
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export interface PlacesDirectoryProps {
  /** Endpoint REST del directorio: rider por token, rider con sesión o admin. */
  apiBase: string;
  /** Modo staff: muestra controles de moderación y permite eliminar. */
  staffMode?: boolean;
  /** Si el usuario actual puede registrar lugares nuevos. */
  canCreate?: boolean;
  /** Oculta acciones de edición (perfil de conductor pausado o inactivo). */
  readOnly?: boolean;
  title?: string;
  subtitle?: string;
}

export function PlacesDirectory({
  apiBase,
  staffMode = false,
  canCreate = true,
  readOnly = false,
  title = "Mapa orientativo de Ivirgarzama",
  subtitle = "Negocios, mercados y puntos de referencia con su ubicación, horario y contacto para llegar sin perderte.",
}: PlacesDirectoryProps) {
  const [places, setPlaces] = useState<MapPlaceDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    MapPlaceCategory | "ALL"
  >("ALL");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [listLimit, setListLimit] = useState(LIST_PAGE_SIZE);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formState, setFormState] = useState<FormState | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  const [userLoc, setUserLoc] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [gpsState, setGpsState] = useState<"idle" | "locating" | "error">(
    "idle"
  );
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<LeafletNamespace | null>(null);
  const placesLayerRef = useRef<LayerGroup | null>(null);
  const userLayerRef = useRef<LayerGroup | null>(null);
  const markersRef = useRef<Map<string, Marker>>(new Map());
  const prevSelectedRef = useRef<string | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const flashTimerRef = useRef<number | null>(null);
  const openPlaceRef = useRef<(id: string) => void>(() => {});

  const showFlash = useCallback((message: string) => {
    setFlash(message);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlash(null), 4500);
  }, []);

  useEffect(
    () => () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    },
    []
  );

  // Mantener el estado abierto/cerrado al día sin recargar.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadPlaces = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch(apiBase, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        throw new Error(
          data?.error || "No se pudo cargar el directorio del mapa."
        );
      }
      setPlaces(Array.isArray(data.places) ? (data.places as MapPlaceDTO[]) : []);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "No se pudo cargar el directorio del mapa."
      );
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    void loadPlaces();
  }, [loadPlaces]);

  // Inicializar Leaflet una sola vez; los filtros solo agregan/quitan capas.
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
    let observer: ResizeObserver | null = null;

    import("leaflet").then((loaded) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      const L = unwrapLeaflet(loaded);
      leafletRef.current = L;

      const map = L.map(containerRef.current, {
        center: [IVIRGARZAMA_CENTER.lat, IVIRGARZAMA_CENTER.lng],
        zoom: 14,
        zoomControl: false,
        attributionControl: false,
      });

      L.tileLayer("https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
        maxZoom: 20,
        attribution: "© Google Maps",
      }).addTo(map);

      const placesLayer = L.layerGroup().addTo(map);
      const userLayer = L.layerGroup().addTo(map);
      userLayerRef.current = userLayer;
      placesLayerRef.current = placesLayer;
      mapRef.current = map;
      setMapReady(true);

      window.setTimeout(() => map.invalidateSize(), 150);
      if (typeof ResizeObserver !== "undefined" && containerRef.current) {
        observer = new ResizeObserver(() => mapRef.current?.invalidateSize());
        observer.observe(containerRef.current);
      }
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      markersRef.current.clear();
      prevSelectedRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      leafletRef.current = null;
      placesLayerRef.current = null;
      userLayerRef.current = null;
      setMapReady(false);
    };
  }, []);

  useEffect(() => {
    if (!mapReady) return;
    const timer = window.setTimeout(
      () => mapRef.current?.invalidateSize(),
      180
    );
    return () => window.clearTimeout(timer);
  }, [expanded, mapReady]);

  const placesById = useMemo(
    () => new Map(places.map((place) => [place.id, place])),
    [places]
  );
  const placesByIdRef = useRef(placesById);
  placesByIdRef.current = placesById;

  useEffect(() => {
    openPlaceRef.current = (id: string) => setSelectedId(id);
  }, []);

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<MapPlaceCategory, number>> = {};
    for (const place of places) {
      counts[place.category] = (counts[place.category] ?? 0) + 1;
    }
    return counts;
  }, [places]);

  const filtered = useMemo(() => {
    const terms = normalizeText(query).split(/\s+/).filter(Boolean);
    const list = places.filter((place) => {
      if (categoryFilter !== "ALL" && place.category !== categoryFilter) {
        return false;
      }
      if (onlyOpen) {
        const status = getMapPlaceOpenStatus(place.hours ?? [], now);
        if (status.state !== "open") return false;
      }
      if (terms.length === 0) return true;
      const haystack = normalizeText(
        [
          place.name,
          place.address ?? "",
          place.description ?? "",
          placeCategoryMeta(place.category).label,
          place.phone ?? "",
        ].join(" ")
      );
      return terms.every((term) => haystack.includes(term));
    });

    if (userLoc) {
      return [...list].sort(
        (a, b) =>
          distanceKm(userLoc, { lat: a.latitude, lng: a.longitude }) -
          distanceKm(userLoc, { lat: b.latitude, lng: b.longitude })
      );
    }
    return list;
  }, [places, query, categoryFilter, onlyOpen, userLoc, now]);

  const visibleIds = useMemo(
    () => new Set(filtered.map((place) => place.id)),
    [filtered]
  );

  const selectedPlace = selectedId ? placesById.get(selectedId) ?? null : null;

  useEffect(() => {
    setListLimit(LIST_PAGE_SIZE);
  }, [query, categoryFilter, onlyOpen]);

  // Reconstruir marcadores cuando cambia el directorio (no al filtrar).
  useEffect(() => {
    if (!mapReady) return;
    const L = leafletRef.current;
    const layer = placesLayerRef.current;
    if (!L || !layer) return;

    layer.clearLayers();
    markersRef.current.clear();
    prevSelectedRef.current = null;

    for (const place of places) {
      const marker = L.marker([place.latitude, place.longitude], {
        icon: markerIcon(L, place, false),
        keyboard: false,
        title: place.name,
        riseOnHover: true,
      });
      marker.on("click", () => openPlaceRef.current(place.id));
      // bindTooltip interpreta strings como HTML: se escapa el nombre para
      // evitar XSS almacenado desde nombres registrados por terceros.
      marker.bindTooltip(escapeHtml(place.name), {
        direction: "top",
        offset: [0, -16],
        opacity: 0.95,
      });
      markersRef.current.set(place.id, marker);
    }
  }, [mapReady, places]);

  // Mostrar solo los marcadores que pasan los filtros actuales.
  useEffect(() => {
    if (!mapReady) return;
    const layer = placesLayerRef.current;
    if (!layer) return;
    for (const [id, marker] of markersRef.current) {
      const shouldShow = visibleIds.has(id);
      const isShown = layer.hasLayer(marker);
      if (shouldShow && !isShown) layer.addLayer(marker);
      else if (!shouldShow && isShown) layer.removeLayer(marker);
    }
  }, [mapReady, visibleIds, places]);

  // Resaltar el marcador seleccionado sin reconstruir toda la capa.
  useEffect(() => {
    if (!mapReady) return;
    const L = leafletRef.current;
    if (!L) return;
    const previousId = prevSelectedRef.current;
    if (previousId && previousId !== selectedId) {
      const previousMarker = markersRef.current.get(previousId);
      const previousPlace = placesByIdRef.current.get(previousId);
      if (previousMarker && previousPlace) {
        previousMarker.setIcon(markerIcon(L, previousPlace, false));
        previousMarker.setZIndexOffset(0);
      }
    }
    if (selectedId) {
      const marker = markersRef.current.get(selectedId);
      const place = placesByIdRef.current.get(selectedId);
      if (marker && place) {
        if (
          placesLayerRef.current &&
          !placesLayerRef.current.hasLayer(marker)
        ) {
          placesLayerRef.current.addLayer(marker);
        }
        marker.setIcon(markerIcon(L, place, true));
        marker.setZIndexOffset(1000);
      }
    }
    prevSelectedRef.current = selectedId;
  }, [mapReady, selectedId, places]);

  // Punto naranja de "mi ubicación" cuando el conductor comparte su GPS.
  useEffect(() => {
    if (!mapReady) return;
    const L = leafletRef.current;
    const layer = userLayerRef.current;
    if (!L || !layer) return;
    layer.clearLayers();
    if (!userLoc) return;
    const icon = L.divIcon({
      className: "tropigo-user-location",
      html: '<div style="width:20px;height:20px;border-radius:9999px;background:#C84B09;border:3px solid #FFFFFF;box-shadow:0 0 0 6px rgba(200,75,9,0.22),0 2px 6px rgba(42,27,44,0.35);"></div>',
      iconSize: [20, 20],
      iconAnchor: [10, 10],
    });
    L.marker([userLoc.lat, userLoc.lng], {
      icon,
      interactive: false,
      keyboard: false,
      zIndexOffset: 5000,
    }).addTo(layer);
  }, [mapReady, userLoc]);

  // Cerrar ficha o pantalla completa con Escape.
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || formState) return;
      if (selectedId) setSelectedId(null);
      else if (expanded) setExpanded(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [formState, selectedId, expanded]);

  const handleLocate = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsState("error");
      setGpsMessage("Este dispositivo no permite GPS en el navegador.");
      return;
    }
    setGpsState("locating");
    setGpsMessage(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const loc = {
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        };
        setUserLoc(loc);
        setGpsState("idle");
        const map = mapRef.current;
        if (map) {
          map.setView(
            [loc.lat, loc.lng],
            Math.max(map.getZoom(), 16),
            { animate: true }
          );
        }
      },
      () => {
        setGpsState("error");
        setGpsMessage(
          "No se pudo obtener tu ubicación. Activa el permiso de GPS o toca el mapa."
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  };

  const focusOnMap = (place: MapPlaceDTO, openDetail: boolean) => {
    setSelectedId(openDetail ? place.id : null);
    const map = mapRef.current;
    if (!map) return;
    const zoom = Math.max(map.getZoom(), 16);
    map.setView([place.latitude, place.longitude], zoom, { animate: true });
  };

  const handleSaved = (saved: MapPlaceDTO, created: boolean) => {
    setPlaces((prev) => {
      const exists = prev.some((item) => item.id === saved.id);
      if (exists) {
        return prev.map((item) => (item.id === saved.id ? saved : item));
      }
      return [saved, ...prev];
    });
    setFormState(null);
    setSelectedId(null);
    showFlash(
      created
        ? `"${saved.name}" se agregó al mapa de Ivirgarzama.`
        : `Se guardaron los cambios de "${saved.name}".`
    );
    const map = mapRef.current;
    if (map) {
      map.setView(
        [saved.latitude, saved.longitude],
        Math.max(map.getZoom(), 16),
        { animate: true }
      );
    }
  };

  const handleDeleted = (id: string) => {
    const removed = placesById.get(id);
    setPlaces((prev) => prev.filter((item) => item.id !== id));
    setFormState(null);
    setSelectedId(null);
    showFlash(
      removed
        ? `"${removed.name}" se eliminó del directorio.`
        : "El lugar se eliminó del directorio."
    );
  };

  const activeFilterCount =
    (categoryFilter !== "ALL" ? 1 : 0) + (onlyOpen ? 1 : 0);
  const clearFilters = () => {
    setQuery("");
    setCategoryFilter("ALL");
    setOnlyOpen(false);
  };

  const visiblePlaces = filtered.slice(0, listLimit);
  const selectedStatus = selectedPlace
    ? getMapPlaceOpenStatus(selectedPlace.hours ?? [], now)
    : null;
  const today = boliviaDay(now);

  const mapWrapperClass = expanded
    ? "relative min-h-0 w-full flex-1 overflow-hidden rounded-2xl border border-[#EDE4D7] bg-[#EDE4D7]"
    : "relative h-[54vh] max-h-[470px] min-h-[320px] w-full overflow-hidden rounded-2xl border border-[#EDE4D7] bg-[#EDE4D7]";

  return (
    <section className="space-y-3">
      <div
        className={
          expanded
            ? "fixed inset-0 z-[1100] flex flex-col gap-2 bg-[#FAF7F2] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]"
            : "space-y-3"
        }
      >
        {expanded && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EDE4D7] bg-white px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-[#2A1B2C]">
                Mapa de Ivirgarzama
              </p>
              <p className="truncate text-[11px] text-[#7A6A75]">
                {filtered.length} lugar{filtered.length === 1 ? "" : "es"}{" "}
                visibles · toca un marcador
              </p>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className={`${PRIMARY_BUTTON} shrink-0 px-3.5 ${RING}`}
            >
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
              Reducir
            </button>
          </div>
        )}

        {!expanded && (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-[19px] font-bold leading-tight text-[#2A1B2C]">
                {title}
              </h2>
              <p className="mt-0.5 text-[12px] leading-snug text-[#7A6A75]">
                {subtitle}
              </p>
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={() => setFormState({ mode: "create" })}
                className={`${PRIMARY_BUTTON} shrink-0 px-3.5 ${RING}`}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Registrar
              </button>
            )}
          </div>
        )}

        {!expanded && (
          <div className="space-y-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A6A75]"
                aria-hidden="true"
              />
              <label htmlFor="map-place-search" className="sr-only">
                Buscar negocio, mercado o calle
              </label>
              <input
                id="map-place-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar negocio, mercado, calle o categoría…"
                className={`min-h-12 w-full rounded-xl border border-[#EDE4D7] bg-white pl-9 pr-11 text-[13px] text-[#2A1B2C] outline-none placeholder:text-[#7A6A75] focus:border-[#004D2E] focus:ring-2 focus:ring-[#004D2E]/15 ${RING}`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Borrar búsqueda"
                  className={`absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-[#7A6A75] hover:bg-[#FAF7F2] ${RING}`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div
              className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1"
              role="group"
              aria-label="Filtros del directorio"
            >
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter("ALL");
                  setOnlyOpen(false);
                }}
                aria-pressed={
                  categoryFilter === "ALL" && !onlyOpen
                }
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[12px] font-bold transition-colors ${RING} ${
                  categoryFilter === "ALL" && !onlyOpen
                    ? "border-[#004D2E] bg-[#004D2E] text-white"
                    : "border-[#EDE4D7] bg-white text-[#2A1B2C]"
                }`}
              >
                Todos
                <span className="tabular-nums opacity-80">{places.length}</span>
              </button>

              <button
                type="button"
                onClick={() => setOnlyOpen((prev) => !prev)}
                aria-pressed={onlyOpen}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[12px] font-bold transition-colors ${RING} ${
                  onlyOpen
                    ? "border-[#004D2E] bg-[#EAF3EC] text-[#004D2E]"
                    : "border-[#EDE4D7] bg-white text-[#2A1B2C]"
                }`}
              >
                <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                Abiertos ahora
              </button>

              {CATEGORY_ORDER.filter(
                (category) => (categoryCounts[category] ?? 0) > 0
              ).map((category) => {
                const meta = MAP_PLACE_CATEGORY_META[category];
                const active = categoryFilter === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() =>
                      setCategoryFilter((prev) =>
                        prev === category ? "ALL" : category
                      )
                    }
                    aria-pressed={active}
                    className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[12px] font-bold transition-colors ${RING} ${
                      active
                        ? "border-[#004D2E] bg-[#004D2E] text-white"
                        : "border-[#EDE4D7] bg-white text-[#2A1B2C]"
                    }`}
                  >
                    <span aria-hidden="true">{meta.emoji}</span>
                    {meta.chipLabel}
                    <span className="tabular-nums opacity-80">
                      {categoryCounts[category] ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {flash && (
          <div
            role="status"
            className="flex items-start justify-between gap-2 rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] px-3.5 py-2.5 text-[12.5px] font-semibold leading-snug text-[#004D2E]"
          >
            <span>{flash}</span>
            <button
              type="button"
              onClick={() => setFlash(null)}
              aria-label="Cerrar aviso"
              className={`-my-1 -mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg ${RING}`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className={mapWrapperClass}>
          <div
            ref={containerRef}
            role="application"
            aria-label="Mapa orientativo de Ivirgarzama con negocios y puntos de referencia"
            className="z-0 h-full w-full"
          />

          <div className="pointer-events-none absolute left-2.5 top-2.5 z-[900] flex flex-col gap-1.5">
            <span className="pointer-events-auto inline-flex w-fit items-center gap-1.5 rounded-full border border-[#EDE4D7] bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#2A1B2C] shadow-sm backdrop-blur-sm">
              <MapPin className="h-3 w-3 text-[#004D2E]" aria-hidden="true" />
              {loading
                ? "Cargando lugares…"
                : `${filtered.length} lugar${filtered.length === 1 ? "" : "es"}${
                    activeFilterCount > 0 || query ? " filtrados" : ""
                  }`}
            </span>
            {userLoc && (
              <span className="pointer-events-auto inline-flex w-fit items-center gap-1.5 rounded-full border border-[#EDE4D7] bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#C84B09] shadow-sm">
                <span
                  className="h-2 w-2 rounded-full bg-[#C84B09]"
                  aria-hidden="true"
                />
                Tu ubicación
              </span>
            )}
          </div>

          <div className="absolute right-2.5 top-2.5 z-[900] flex flex-col items-end gap-1.5">
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#EDE4D7] bg-white/95 px-3 text-[11.5px] font-bold text-[#2A1B2C] shadow-sm ${RING}`}
              >
                {expanded ? (
                  <Minimize2 className="h-3.5 w-3.5 text-[#004D2E]" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5 text-[#004D2E]" aria-hidden="true" />
                )}
                {expanded ? "Reducir" : "Ampliar"}
              </button>
              <button
                type="button"
                onClick={() =>
                  mapRef.current?.setView(
                    [IVIRGARZAMA_CENTER.lat, IVIRGARZAMA_CENTER.lng],
                    14
                  )
                }
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#EDE4D7] bg-white/95 px-3 text-[11.5px] font-bold text-[#2A1B2C] shadow-sm ${RING}`}
              >
                <Crosshair className="h-3.5 w-3.5 text-[#004D2E]" aria-hidden="true" />
                Centro
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleLocate}
                disabled={gpsState === "locating"}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#EDE4D7] bg-white/95 px-3 text-[11.5px] font-bold text-[#004D2E] shadow-sm disabled:opacity-60 ${RING}`}
              >
                {gpsState === "locating" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {gpsState === "locating" ? "Buscando…" : "Mi GPS"}
              </button>
            </div>

            <div className="mt-0.5 flex flex-col overflow-hidden rounded-xl border border-[#EDE4D7] bg-white/95 shadow-sm">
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

          <span className="pointer-events-none absolute bottom-1.5 left-2.5 z-[900] rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-[#7A6A75]">
            © Google Maps · Ivirgarzama
          </span>
        </div>

        {gpsMessage && (
          <p
            role="alert"
            className="rounded-xl border border-[#F3C9BF] bg-[#FDF0EC] px-3 py-2 text-[12px] font-semibold leading-snug text-[#A22A1A]"
          >
            {gpsMessage}
          </p>
        )}
      </div>

      {!expanded && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-[#2A1B2C]">
              <ListIcon className="h-4 w-4 text-[#004D2E]" aria-hidden="true" />
              Negocios y puntos
              <span className="font-semibold text-[#7A6A75]">
                ({filtered.length})
              </span>
            </h3>
            {activeFilterCount > 0 || query ? (
              <button
                type="button"
                onClick={clearFilters}
                className={`inline-flex min-h-11 items-center gap-1 rounded-xl px-2.5 text-[12px] font-bold text-[#004D2E] hover:bg-[#EAF3EC] ${RING}`}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Limpiar filtros
              </button>
            ) : (
              userLoc && (
                <span className="text-[11.5px] font-semibold text-[#7A6A75]">
                  Ordenado por distancia
                </span>
              )
            )}
          </div>

          {loading && (
            <div className="space-y-2" aria-busy="true" aria-label="Cargando lugares">
              {[0, 1, 2, 3].map((index) => (
                <div
                  key={index}
                  className="flex items-center gap-3 rounded-2xl border border-[#EDE4D7] bg-white p-3"
                >
                  <span className="h-11 w-11 shrink-0 rounded-full bg-[#FAF7F2]" />
                  <span className="flex-1 space-y-2">
                    <span className="block h-3 w-2/3 rounded bg-[#FAF7F2]" />
                    <span className="block h-2.5 w-1/2 rounded bg-[#FAF7F2]" />
                  </span>
                </div>
              ))}
              <p className="text-center text-[12px] text-[#7A6A75]">
                Cargando el directorio de Ivirgarzama…
              </p>
            </div>
          )}

          {!loading && loadError && (
            <div
              role="alert"
              className="space-y-3 rounded-2xl border border-[#F3C9BF] bg-[#FDF0EC] p-4 text-[12.5px] font-semibold text-[#A22A1A]"
            >
              <p>{loadError}</p>
              <button
                type="button"
                onClick={() => void loadPlaces()}
                className={`${SECONDARY_BUTTON} ${RING}`}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Reintentar
              </button>
            </div>
          )}

          {!loading && !loadError && filtered.length === 0 && (
            <div className="rounded-2xl border border-[#EDE4D7] bg-white p-6 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#FAF7F2] text-[#7A6A75]">
                <Search className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-2 text-[13px] font-bold text-[#2A1B2C]">
                {places.length === 0
                  ? "Aún no hay lugares registrados"
                  : "No encontramos lugares con ese filtro"}
              </p>
              <p className="mt-1 text-[12px] leading-snug text-[#7A6A75]">
                {places.length === 0
                  ? "Registra el primer negocio o punto de referencia tocando el mapa."
                  : "Prueba con otro nombre o limpia los filtros para ver todo el directorio."}
              </p>
              {places.length > 0 && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className={`${SECONDARY_BUTTON} mt-3 ${RING}`}
                >
                  Ver todos los lugares
                </button>
              )}
            </div>
          )}

          {!loading && !loadError && visiblePlaces.length > 0 && (
            <ul className="space-y-2">
              {visiblePlaces.map((place) => {
                const meta = placeCategoryMeta(place.category);
                const status = getMapPlaceOpenStatus(place.hours ?? [], now);
                const distance = userLoc
                  ? distanceKm(userLoc, {
                      lat: place.latitude,
                      lng: place.longitude,
                    })
                  : null;
                return (
                  <li key={place.id}>
                    <button
                      type="button"
                      onClick={() => focusOnMap(place, true)}
                      className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border border-[#EDE4D7] bg-white p-3 text-left transition-colors hover:bg-[#FAF7F2] ${RING}`}
                    >
                      <PlaceLogo
                        logoUrl={place.logoUrl}
                        category={place.category}
                        className="h-11 w-11"
                        emojiClassName="text-[20px]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[13px] font-bold text-[#2A1B2C]">
                            {place.name}
                          </span>
                          {place.isVerified && (
                            <BadgeCheck
                              className="h-4 w-4 shrink-0 text-[#004D2E]"
                              aria-label="Verificado por TropiGO"
                            />
                          )}
                          {!place.isActive && (
                            <span className="shrink-0 rounded-full bg-[#FDF0EC] px-2 py-0.5 text-[10.5px] font-bold text-[#A22A1A]">
                              Oculto
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#7A6A75]">
                          <span>
                            {meta.emoji} {meta.label}
                          </span>
                          {place.address && (
                            <span className="truncate">· {place.address}</span>
                          )}
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              status.state === "open"
                                ? "bg-[#EAF3EC] text-[#004D2E]"
                                : status.state === "closed"
                                ? "bg-[#FDF0EC] text-[#A22A1A]"
                                : "bg-[#FAF7F2] text-[#7A6A75]"
                            }`}
                          >
                            {status.label}
                          </span>
                          {distance != null && (
                            <span className="rounded-full bg-[#FAF7F2] px-2 py-0.5 text-[11px] font-semibold text-[#2A1B2C]">
                              a {formatDistance(distance)}
                            </span>
                          )}
                        </span>
                      </span>
                      <span
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#FAF7F2] text-[#004D2E]"
                        aria-hidden="true"
                      >
                        <MapPin className="h-4 w-4" />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {!loading && !loadError && filtered.length > visiblePlaces.length && (
            <button
              type="button"
              onClick={() => setListLimit((prev) => prev + LIST_PAGE_SIZE)}
              className={`${SECONDARY_BUTTON} w-full ${RING}`}
            >
              Mostrar más lugares (
              {filtered.length - visiblePlaces.length} restantes)
            </button>
          )}

          <p className="flex items-start gap-1.5 rounded-xl bg-[#FAF7F2] px-3 py-2.5 text-[11.5px] leading-snug text-[#7A6A75]">
            <Navigation className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#004D2E]" aria-hidden="true" />
            Toca un negocio de la lista o un marcador del mapa para ver su
            horario, teléfono y abrir la ruta en Google Maps.
          </p>
        </div>
      )}

      {selectedPlace && selectedStatus && (
        <div className="fixed inset-0 z-[1250] flex items-end justify-center sm:items-center sm:p-4">
          <div
            className="absolute inset-0 bg-[#2A1B2C]/55"
            aria-hidden="true"
            onClick={() => setSelectedId(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="place-detail-title"
            className="relative z-10 flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-[#EDE4D7] bg-[#FAF7F2] sm:rounded-2xl"
          >
            <div className="flex items-start gap-3 border-b border-[#EDE4D7] bg-white px-4 py-3.5">
              <PlaceLogo
                logoUrl={selectedPlace.logoUrl}
                category={selectedPlace.category}
                className="h-14 w-14"
                emojiClassName="text-[24px]"
              />
              <div className="min-w-0 flex-1">
                <h2
                  id="place-detail-title"
                  className="break-words font-display text-[18px] font-bold leading-tight text-[#2A1B2C]"
                >
                  {selectedPlace.name}
                </h2>
                <p className="mt-0.5 text-[12px] font-semibold text-[#7A6A75]">
                  {placeCategoryMeta(selectedPlace.category).emoji}{" "}
                  {placeCategoryMeta(selectedPlace.category).label}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      selectedStatus.state === "open"
                        ? "bg-[#EAF3EC] text-[#004D2E]"
                        : selectedStatus.state === "closed"
                        ? "bg-[#FDF0EC] text-[#A22A1A]"
                        : "bg-[#FAF7F2] text-[#7A6A75]"
                    }`}
                  >
                    {selectedStatus.label}
                  </span>
                  {selectedPlace.isVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF3EC] px-2 py-0.5 text-[11px] font-bold text-[#004D2E]">
                      <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Verificado
                    </span>
                  )}
                  {!selectedPlace.isActive && (
                    <span className="rounded-full bg-[#FDF0EC] px-2 py-0.5 text-[11px] font-bold text-[#A22A1A]">
                      Oculto en el mapa
                    </span>
                  )}
                  {userLoc && (
                    <span className="rounded-full bg-[#FAF7F2] px-2 py-0.5 text-[11px] font-bold text-[#2A1B2C]">
                      a{" "}
                      {formatDistance(
                        distanceKm(userLoc, {
                          lat: selectedPlace.latitude,
                          lng: selectedPlace.longitude,
                        })
                      )}
                      de ti
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Cerrar ficha del lugar"
                className={`-mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[#7A6A75] hover:bg-[#FAF7F2] ${RING}`}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {meaningfulDescription(selectedPlace) && (
                <p className="text-[12.5px] leading-relaxed text-[#2A1B2C]">
                  {meaningfulDescription(selectedPlace)}
                </p>
              )}

              <div className="space-y-2 rounded-2xl border border-[#EDE4D7] bg-white p-3.5">
                {selectedPlace.address && (
                  <div className="flex items-start gap-2.5">
                    <MapPin
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#004D2E]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                        Dirección o referencia
                      </p>
                      <p className="text-[12.5px] font-semibold leading-snug text-[#2A1B2C]">
                        {selectedPlace.address}
                      </p>
                    </div>
                  </div>
                )}
                {selectedPlace.phone && (
                  <div className="flex items-start gap-2.5">
                    <Phone
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#004D2E]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                        Teléfono
                      </p>
                      <p className="text-[12.5px] font-semibold leading-snug text-[#2A1B2C]">
                        {selectedPlace.phone}
                      </p>
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-2.5">
                  <Crosshair
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#004D2E]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                      Ubicación exacta
                    </p>
                    <p className="text-[12px] font-semibold tabular-nums leading-snug text-[#2A1B2C]">
                      {selectedPlace.latitude.toFixed(6)},{" "}
                      {selectedPlace.longitude.toFixed(6)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#7A6A75]">
                      {MAP_PLACE_SOURCE_LABELS[selectedPlace.source] ||
                        "Directorio TropiGO"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#EDE4D7] bg-white p-3.5">
                <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-[#2A1B2C]">
                  <Clock3 className="h-4 w-4 text-[#004D2E]" aria-hidden="true" />
                  Horario de atención
                </h3>
                {selectedPlace.hours.length === 0 ? (
                  <p className="mt-2 text-[12px] text-[#7A6A75]">
                    Horario no registrado. Confirma con el negocio antes de ir.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-[#EDE4D7]">
                    {WEEK_ORDER.map((day) => {
                      const entry = selectedPlace.hours.find(
                        (item) => item.day === day
                      );
                      const isToday = day === today;
                      return (
                        <li
                          key={day}
                          className={`flex items-center justify-between gap-2 py-1.5 text-[12px] ${
                            isToday ? "font-bold text-[#2A1B2C]" : "text-[#2A1B2C]"
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            {DAY_LABELS[day]}
                            {isToday && (
                              <span className="rounded-full bg-[#FDF2CC] px-1.5 py-0.5 text-[10px] font-bold text-[#7A5200]">
                                Hoy
                              </span>
                            )}
                          </span>
                          <span
                            className={`tabular-nums ${
                              !entry || entry.closed
                                ? "text-[#7A6A75]"
                                : ""
                            }`}
                          >
                            {!entry || entry.closed
                              ? "Cerrado"
                              : `${entry.open} – ${entry.close}`}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                <a
                  href={mapsDirectionsHref(
                    selectedPlace.latitude,
                    selectedPlace.longitude
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className={`${PRIMARY_BUTTON} ${RING}`}
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Cómo llegar
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(null);
                    const map = mapRef.current;
                    if (map) {
                      map.setView(
                        [selectedPlace.latitude, selectedPlace.longitude],
                        Math.max(map.getZoom(), 17),
                        { animate: true }
                      );
                    }
                  }}
                  className={`${SECONDARY_BUTTON} ${RING}`}
                >
                  <MapPin className="h-4 w-4 text-[#004D2E]" aria-hidden="true" />
                  Ver en el mapa
                </button>
                {telHref(selectedPlace.phone) && (
                  <a
                    href={telHref(selectedPlace.phone)}
                    className={`${SECONDARY_BUTTON} ${RING}`}
                  >
                    <Phone className="h-4 w-4 text-[#004D2E]" aria-hidden="true" />
                    Llamar
                  </a>
                )}
                {whatsappHref(selectedPlace.phone) && (
                  <a
                    href={whatsappHref(selectedPlace.phone)}
                    target="_blank"
                    rel="noreferrer"
                    className={`${SECONDARY_BUTTON} ${RING}`}
                  >
                    <MessageCircle
                      className="h-4 w-4 text-[#004D2E]"
                      aria-hidden="true"
                    />
                    WhatsApp
                  </a>
                )}
                {selectedPlace.canEdit && !readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      setFormState({ mode: "edit", place: selectedPlace });
                    }}
                    className={`${SECONDARY_BUTTON} min-[420px]:col-span-2 ${RING}`}
                  >
                    <Pencil className="h-4 w-4 text-[#004D2E]" aria-hidden="true" />
                    Editar datos del lugar
                  </button>
                )}
              </div>

              {selectedPlace.canEdit && !readOnly && (
                <p className="text-[11px] leading-snug text-[#7A6A75]">
                  ¿Datos desactualizados? Edítalos para que otros conductores
                  lleguen bien. Solo tú y la central pueden corregir coordenadas
                  de este registro.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {formState && (
        <PlaceFormSheet
          apiBase={apiBase}
          editing={formState.mode === "edit"}
          place={formState.mode === "edit" ? formState.place : null}
          staff={staffMode}
          onClose={() => setFormState(null)}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
        />
      )}
    </section>
  );
}
