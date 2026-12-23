/**
 * Directorio orientativo de Ivirgarzama: reglas puras compartidas entre
 * servidor y cliente (categorías, horarios, validación y enlaces de contacto).
 */

export const MAP_PLACE_CATEGORIES = [
  "TIENDA",
  "RESTAURANTE",
  "MERCADO",
  "HOSPITAL",
  "HOTEL",
  "EDUCACION",
  "TERMINAL",
  "RESIDENCIAL",
  "CALLE",
  "GENERAL",
] as const;

export type MapPlaceCategory = (typeof MAP_PLACE_CATEGORIES)[number];

export interface MapPlaceCategoryMeta {
  /** Etiqueta larga para la ficha del lugar. */
  label: string;
  /** Etiqueta corta para los filtros del mapa. */
  chipLabel: string;
  emoji: string;
}

export const MAP_PLACE_CATEGORY_META: Record<
  MapPlaceCategory,
  MapPlaceCategoryMeta
> = {
  TIENDA: { label: "Tienda o comercio", chipLabel: "Tiendas", emoji: "🏪" },
  RESTAURANTE: {
    label: "Restaurante o comida",
    chipLabel: "Comida",
    emoji: "🍽️",
  },
  MERCADO: { label: "Mercado o abasto", chipLabel: "Mercados", emoji: "🛒" },
  HOSPITAL: { label: "Salud o farmacia", chipLabel: "Salud", emoji: "🏥" },
  HOTEL: { label: "Hotel o alojamiento", chipLabel: "Hoteles", emoji: "🏨" },
  EDUCACION: { label: "Colegio o instituto", chipLabel: "Educación", emoji: "🎓" },
  TERMINAL: { label: "Terminal o parada", chipLabel: "Terminal", emoji: "🚌" },
  RESIDENCIAL: {
    label: "Barrio o urbanización",
    chipLabel: "Barrios",
    emoji: "🏘️",
  },
  CALLE: { label: "Calle o avenida", chipLabel: "Calles", emoji: "🛣️" },
  GENERAL: { label: "Punto clave", chipLabel: "Puntos clave", emoji: "📍" },
};

export const MAP_PLACE_SOURCE_LABELS: Record<string, string> = {
  BASE: "Directorio base",
  MERCHANT: "Comercio TropiGO",
  RIDER: "Registrado por conductor",
  STAFF: "Registrado por TropiGO",
};

export const MAP_PLACE_QUICK_FILTERS = [
  "RESTAURANTES",
  "FARMACIAS",
  "LICORERIAS",
] as const;

export type MapPlaceQuickFilter = (typeof MAP_PLACE_QUICK_FILTERS)[number];

export interface MapPlaceQuickFilterMeta {
  label: string;
  singular: string;
  emoji: string;
}

export const MAP_PLACE_QUICK_FILTER_META: Record<
  MapPlaceQuickFilter,
  MapPlaceQuickFilterMeta
> = {
  RESTAURANTES: {
    label: "Restaurantes",
    singular: "Restaurante",
    emoji: "🍽️",
  },
  FARMACIAS: { label: "Farmacias", singular: "Farmacia", emoji: "💊" },
  LICORERIAS: { label: "Licorerías", singular: "Licorería", emoji: "🍺" },
};

function normalizePlaceName(value: string): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const LICORERIA_NAME_PATTERN =
  /\b(licorerias?|licores?|vinos?|cervecerias?|chicherias?)\b/;

/**
 * Filtros rápidos "Solo ver" sin migración ni altas: se derivan de la
 * categoría (restaurantes) o del nombre del lugar (farmacias y licorerías).
 * No escribe en la base ni modifica los lugares existentes.
 */
export function matchesMapPlaceQuickFilter(
  place: { name: string; category: MapPlaceCategory },
  filter: MapPlaceQuickFilter
): boolean {
  if (filter === "RESTAURANTES") return place.category === "RESTAURANTE";
  const name = normalizePlaceName(place.name);
  if (filter === "FARMACIAS") {
    return (
      name.includes("farmacia") ||
      name.includes("farma") ||
      name.includes("botica") ||
      name.includes("drogueria")
    );
  }
  return LICORERIA_NAME_PATTERN.test(name);
}

/** Límites generosos que cubren todo Ivirgarzama y sus alrededores cercanos. */
export const IVIRGARZAMA_BOUNDS = {
  minLat: -17.16,
  maxLat: -16.92,
  minLng: -64.98,
  maxLng: -64.76,
};

export const MAX_LOGO_BYTES = 400 * 1024;
const MAX_LOGO_DATA_URL_LENGTH = Math.ceil((MAX_LOGO_BYTES * 4) / 3) + 64;
const MAX_LOGO_REMOTE_LENGTH = 600;
const LOGO_DATA_URL_PATTERN =
  /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const DAY_LABELS = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
] as const;

/** Orden visual de la semana: lunes primero, domingo al final. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export interface MapPlaceHour {
  /** 0 = Domingo, 1 = Lunes, ..., 6 = Sábado (igual que MerchantSchedule). */
  day: number;
  open: string;
  close: string;
  closed: boolean;
}

export interface MapPlaceDTO {
  id: string;
  name: string;
  category: MapPlaceCategory;
  description: string | null;
  address: string | null;
  phone: string | null;
  logoUrl: string | null;
  latitude: number;
  longitude: number;
  /** Vacío cuando el lugar no tiene horario registrado. */
  hours: MapPlaceHour[];
  isActive: boolean;
  isVerified: boolean;
  source: string;
  canEdit: boolean;
  updatedAt: string;
}

export interface MapPlaceActor {
  riderId?: string | null;
  userId?: string | null;
  isStaff?: boolean;
}

export interface MapPlaceWriteData {
  name: string;
  category: MapPlaceCategory;
  description: string | null;
  address: string | null;
  phone: string | null;
  latitude: number;
  longitude: number;
  /** Solo está presente si el cliente envió "hours" o "hoursJson". */
  hoursJson?: string | null;
  /** Solo está presente si el cliente envió "logoUrl". */
  logoUrl?: string | null;
}

export function normalizeMapPlaceCategory(value: unknown): MapPlaceCategory {
  const raw = String(value || "").trim().toUpperCase();
  return (MAP_PLACE_CATEGORIES as readonly string[]).includes(raw)
    ? (raw as MapPlaceCategory)
    : "GENERAL";
}

export function distanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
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

function defaultHours(): MapPlaceHour[] {
  return Array.from({ length: 7 }, (_, day) => ({
    day,
    open: "08:00",
    close: "22:00",
    closed: true,
  }));
}

/**
 * Devuelve los 7 días si el lugar tiene horario; arreglo vacío si no tiene.
 * Acepta el formato compacto almacenado ({d,o,c,x}) o el formato API.
 */
export function parseMapHours(raw: string | null | undefined): MapPlaceHour[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [];

    const hours = defaultHours();
    let anyOpen = false;

    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const entry = item as Record<string, unknown>;
      const day = Number(entry.day ?? entry.d);
      if (!Number.isInteger(day) || day < 0 || day > 6) continue;
      const closed = Boolean(entry.closed ?? entry.x ?? false);
      const openRaw = String(entry.open ?? entry.o ?? "").trim();
      const closeRaw = String(entry.close ?? entry.c ?? "").trim();
      const open = TIME_PATTERN.test(openRaw) ? openRaw : "08:00";
      const close = TIME_PATTERN.test(closeRaw) ? closeRaw : "22:00";
      hours[day] = {
        day,
        open,
        close,
        closed: closed || open === close,
      };
      if (!hours[day].closed) anyOpen = true;
    }

    return anyOpen ? hours : [];
  } catch {
    return [];
  }
}

/** Normaliza y guarda el horario como JSON compacto de 7 días. */
export function normalizeHoursInput(
  value: unknown
):
  | { ok: true; hoursJson: string | null }
  | { ok: false; error: string } {
  if (value == null) return { ok: true, hoursJson: null };
  if (!Array.isArray(value)) {
    return { ok: false, error: "El horario debe ser una lista de días." };
  }
  if (value.length === 0) return { ok: true, hoursJson: null };
  if (value.length > 14) {
    return { ok: false, error: "El horario tiene demasiados registros." };
  }

  const hours = defaultHours();
  const seen = new Set<number>();
  let anyOpen = false;

  for (const item of value) {
    if (!item || typeof item !== "object") {
      return { ok: false, error: "Hay un día de horario inválido." };
    }
    const entry = item as Record<string, unknown>;
    const day = Number(entry.day ?? entry.d);
    if (!Number.isInteger(day) || day < 0 || day > 6) {
      return { ok: false, error: "Hay un día de horario inválido." };
    }
    if (seen.has(day)) {
      return { ok: false, error: "Hay un día de horario repetido." };
    }
    seen.add(day);

    const closed = Boolean(entry.closed ?? entry.x ?? false);
    const open = String(entry.open ?? entry.o ?? "").trim();
    const close = String(entry.close ?? entry.c ?? "").trim();

    if (closed) {
      hours[day] = { day, open: "08:00", close: "22:00", closed: true };
      continue;
    }

    if (!TIME_PATTERN.test(open) || !TIME_PATTERN.test(close)) {
      return {
        ok: false,
        error: `${DAY_LABELS[day]}: usa horas válidas (HH:MM).`,
      };
    }
    if (open === close) {
      return {
        ok: false,
        error: `${DAY_LABELS[day]}: la hora de apertura y cierre no pueden ser iguales.`,
      };
    }

    hours[day] = { day, open, close, closed: false };
    anyOpen = true;
  }

  if (!anyOpen) {
    return {
      ok: false,
      error: "Marca al menos un día de atención o desactiva el horario.",
    };
  }

  const compact = hours.map((h) => ({
    d: h.day,
    o: h.open,
    c: h.close,
    x: h.closed,
  }));
  return { ok: true, hoursJson: JSON.stringify(compact) };
}

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map((part) => Number(part));
  return (h || 0) * 60 + (m || 0);
}

function dayLabelLower(day: number): string {
  return DAY_LABELS[day].toLowerCase();
}

/**
 * Estado abierto/cerrado con la hora de Bolivia (UTC-4 todo el año).
 * Soporta horarios nocturnos que cruzan la medianoche.
 */
export function getMapPlaceOpenStatus(
  hours: MapPlaceHour[],
  now: Date = new Date()
): { state: "open" | "closed" | "unknown"; label: string } {
  if (!hours || hours.length === 0) {
    return { state: "unknown", label: "Horario no registrado" };
  }

  const bolivia = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  const day = bolivia.getUTCDay();
  const minutes = bolivia.getUTCHours() * 60 + bolivia.getUTCMinutes();
  const byDay = (d: number) => hours.find((h) => h.day === d);

  const isWithin = (entry: MapPlaceHour, mins: number): boolean => {
    const open = toMinutes(entry.open);
    const close = toMinutes(entry.close);
    if (close > open) return mins >= open && mins < close;
    return mins >= open || mins < close;
  };

  const today = byDay(day);
  if (today && !today.closed && isWithin(today, minutes)) {
    return { state: "open", label: `Abierto ahora · cierra ${today.close}` };
  }

  // Horario nocturno iniciado ayer (ej. 20:00 a 02:00).
  const yesterday = byDay((day + 6) % 7);
  if (
    yesterday &&
    !yesterday.closed &&
    toMinutes(yesterday.close) < toMinutes(yesterday.open) &&
    minutes < toMinutes(yesterday.close)
  ) {
    return {
      state: "open",
      label: `Abierto ahora · cierra ${yesterday.close}`,
    };
  }

  // Próxima apertura en los siguientes 7 días (empezando por lo que resta de hoy).
  for (let offset = 0; offset < 7; offset += 1) {
    const d = (day + offset) % 7;
    const entry = byDay(d);
    if (!entry || entry.closed) continue;
    const open = toMinutes(entry.open);
    if (offset === 0 && open <= minutes) continue;
    const when =
      offset === 0
        ? "hoy"
        : offset === 1
        ? "mañana"
        : `el ${dayLabelLower(d)}`;
    return { state: "closed", label: `Cerrado · abre ${when} ${entry.open}` };
  }

  return { state: "closed", label: "Cerrado" };
}

export function phoneDigits(phone: string | null | undefined): string {
  return String(phone || "").replace(/\D/g, "");
}

/** Número en formato internacional para wa.me (asume Bolivia si son 8 dígitos). */
export function whatsappPhone(phone: string | null | undefined): string {
  const digits = phoneDigits(phone);
  if (!digits) return "";
  if (digits.length === 8) return `591${digits}`;
  if (digits.length === 9 && digits.startsWith("0")) return `591${digits.slice(1)}`;
  return digits;
}

export function telHref(phone: string | null | undefined): string {
  const clean = String(phone || "").replace(/[^\d+]/g, "");
  return clean ? `tel:${clean}` : "";
}

export function whatsappHref(phone: string | null | undefined): string {
  const full = whatsappPhone(phone);
  if (!full) return "";
  return `https://wa.me/${full}`;
}

export function mapsDirectionsHref(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${lat.toFixed(6)},${lng.toFixed(6)}`
  )}`;
}

function validatePhone(
  raw: unknown
): { ok: true; phone: string | null } | { ok: false; error: string } {
  if (raw == null) return { ok: true, phone: null };
  const text = String(raw).trim().replace(/\s+/g, " ");
  if (!text) return { ok: true, phone: null };
  if (text.length > 30 || !/^[0-9+()\-.\s]+$/.test(text)) {
    return {
      ok: false,
      error: "Escribe un número de teléfono válido (ej: 71234567).",
    };
  }
  const digits = text.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) {
    return {
      ok: false,
      error: "El teléfono debe tener entre 7 y 15 dígitos.",
    };
  }
  return { ok: true, phone: text };
}

export function validateLogoInput(
  raw: unknown
): { ok: true; logoUrl: string | null } | { ok: false; error: string } {
  if (raw == null) return { ok: true, logoUrl: null };
  if (typeof raw !== "string") {
    return { ok: false, error: "El logo debe ser una imagen o un enlace." };
  }
  const value = raw.trim();
  if (!value) return { ok: true, logoUrl: null };

  if (value.startsWith("data:")) {
    const match = value.match(LOGO_DATA_URL_PATTERN);
    if (!match) {
      return {
        ok: false,
        error: "El logo debe ser una imagen JPG, PNG o WebP.",
      };
    }
    if (value.length > MAX_LOGO_DATA_URL_LENGTH) {
      return { ok: false, error: "El logo no puede superar 400 KB." };
    }
    const base64 = match[2];
    const padding = base64.endsWith("==")
      ? 2
      : base64.endsWith("=")
      ? 1
      : 0;
    const bytes = Math.floor((base64.length * 3) / 4) - padding;
    if (bytes > MAX_LOGO_BYTES) {
      return { ok: false, error: "El logo no puede superar 400 KB." };
    }
    return { ok: true, logoUrl: value };
  }

  if (value.length > MAX_LOGO_REMOTE_LENGTH) {
    return { ok: false, error: "El enlace del logo es demasiado largo." };
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { ok: false, error: "El enlace del logo debe empezar con https://." };
    }
    return { ok: true, logoUrl: parsed.toString() };
  } catch {
    return { ok: false, error: "El enlace del logo no es válido." };
  }
}

function cleanText(
  value: unknown,
  maxLength: number
): string | null {
  if (value == null) return null;
  const text = String(value).trim().replace(/\s+/g, " ");
  if (!text) return null;
  return text.slice(0, maxLength);
}

/**
 * Valida el contenido completo de un lugar (alta o edición).
 * Los campos de moderación (isVerified/isActive) se manejan aparte y solo
 * los acepta el servicio para personal autorizado.
 */
export function validateMapPlaceInput(
  body: unknown
):
  | { ok: true; data: MapPlaceWriteData }
  | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Datos inválidos." };
  }
  const input = body as Record<string, unknown>;

  const name = String(input.name ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) {
    return {
      ok: false,
      error: "Escribe el nombre del negocio o lugar (2 a 80 caracteres).",
    };
  }

  const category = normalizeMapPlaceCategory(input.category);
  if (
    input.category != null &&
    String(input.category).trim() !== "" &&
    !(MAP_PLACE_CATEGORIES as readonly string[]).includes(
      String(input.category).trim().toUpperCase()
    )
  ) {
    return { ok: false, error: "Elige una categoría válida." };
  }

  const latitude = Number(input.latitude);
  const longitude = Number(input.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return {
      ok: false,
      error: "Toca el mapa para marcar la ubicación del negocio.",
    };
  }
  if (
    latitude < IVIRGARZAMA_BOUNDS.minLat ||
    latitude > IVIRGARZAMA_BOUNDS.maxLat ||
    longitude < IVIRGARZAMA_BOUNDS.minLng ||
    longitude > IVIRGARZAMA_BOUNDS.maxLng
  ) {
    return {
      ok: false,
      error: "La ubicación debe estar dentro de Ivirgarzama.",
    };
  }

  const phoneResult = validatePhone(input.phone);
  if (!phoneResult.ok) return { ok: false, error: phoneResult.error };

  const data: MapPlaceWriteData = {
    name,
    category,
    description: cleanText(input.description, 300),
    address: cleanText(input.address, 160),
    phone: phoneResult.phone,
    latitude: Number(latitude.toFixed(6)),
    longitude: Number(longitude.toFixed(6)),
  };

  if ("hours" in input || "hoursJson" in input) {
    let rawHours: unknown = input.hours;
    if (!("hours" in input) && "hoursJson" in input) {
      if (input.hoursJson == null || input.hoursJson === "") {
        rawHours = null;
      } else if (typeof input.hoursJson === "string") {
        try {
          rawHours = JSON.parse(input.hoursJson);
        } catch {
          return { ok: false, error: "El horario no es válido." };
        }
      } else {
        rawHours = input.hoursJson;
      }
    }
    const hoursResult = normalizeHoursInput(rawHours);
    if (!hoursResult.ok) return { ok: false, error: hoursResult.error };
    data.hoursJson = hoursResult.hoursJson;
  }

  if ("logoUrl" in input) {
    const logoResult = validateLogoInput(input.logoUrl);
    if (!logoResult.ok) return { ok: false, error: logoResult.error };
    data.logoUrl = logoResult.logoUrl;
  }

  return { ok: true, data };
}

/** Enmascara descripciones genéricas del directorio base ("X en Ivirgarzama."). */
export function meaningfulDescription(
  place: Pick<MapPlaceDTO, "name" | "description">
): string | null {
  const description = (place.description || "").trim();
  if (!description) return null;
  const lower = description.toLowerCase();
  const name = place.name.trim().toLowerCase();
  if (
    lower === `${name} en ivirgarzama.` ||
    lower === `${name} en ivirgarzama` ||
    lower === `${name}.` ||
    lower === name
  ) {
    return null;
  }
  return description;
}

/** URL pública del logo: los data URL se sirven por endpoint cacheado. */
export function resolveMapLogoUrl(
  logoUrl: string | null | undefined,
  id: string,
  updatedAt: Date | string
): string | null {
  if (!logoUrl) return null;
  if (logoUrl.startsWith("data:")) {
    const stamp =
      typeof updatedAt === "string"
        ? Date.parse(updatedAt) || Date.now()
        : updatedAt.getTime();
    return `/api/public/map-place-logo/${encodeURIComponent(id)}?v=${stamp}`;
  }
  return logoUrl;
}

export function mapPlaceToDTO(
  place: {
    id: string;
    name: string;
    category: string;
    description: string | null;
    address: string | null;
    phone: string | null;
    logoUrl: string | null;
    latitude: number;
    longitude: number;
    hoursJson: string | null;
    isActive: boolean;
    isVerified: boolean;
    source: string;
    createdByRiderId: string | null;
    createdByUserId: string | null;
    updatedAt: Date;
  },
  actor: MapPlaceActor
): MapPlaceDTO {
  const canEdit =
    Boolean(actor.isStaff) ||
    (actor.riderId != null &&
      place.createdByRiderId != null &&
      place.createdByRiderId === actor.riderId) ||
    (actor.userId != null &&
      place.createdByUserId != null &&
      place.createdByUserId === actor.userId);

  return {
    id: place.id,
    name: place.name,
    category: normalizeMapPlaceCategory(place.category),
    description: place.description,
    address: place.address,
    phone: place.phone,
    logoUrl: resolveMapLogoUrl(place.logoUrl, place.id, place.updatedAt),
    latitude: place.latitude,
    longitude: place.longitude,
    hours: parseMapHours(place.hoursJson),
    isActive: place.isActive,
    isVerified: place.isVerified,
    source: place.source,
    canEdit,
    updatedAt: place.updatedAt.toISOString(),
  };
}
