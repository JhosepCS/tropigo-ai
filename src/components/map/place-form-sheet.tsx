"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Clock3,
  Image as ImageIcon,
  Loader2,
  LocateFixed,
  MapPin,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  DAY_LABELS,
  IVIRGARZAMA_BOUNDS,
  MAP_PLACE_CATEGORIES,
  MAP_PLACE_CATEGORY_META,
  MAX_LOGO_BYTES,
  WEEK_ORDER,
  type MapPlaceCategory,
  type MapPlaceDTO,
} from "@/lib/map/places";
import { PlaceLocationPicker } from "./place-location-picker";
import { PlaceLogo } from "./place-logo";

type HourRow = {
  day: number;
  open: string;
  close: string;
  closed: boolean;
};

const SHORT_DAY_LABELS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

const RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2";
const FIELD =
  "min-h-12 w-full rounded-xl border border-[#EDE4D7] bg-white px-3 text-[13px] text-[#2A1B2C] outline-none placeholder:text-[#7A6A75] focus:border-[#004D2E] focus:ring-2 focus:ring-[#004D2E]/15";
const SECONDARY_BUTTON =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#EDE4D7] bg-white px-4 text-[12.5px] font-bold text-[#2A1B2C] transition-colors hover:bg-[#FAF7F2] disabled:opacity-60";

function defaultHourRows(): HourRow[] {
  return Array.from({ length: 7 }, (_, day) => ({
    day,
    open: "08:00",
    close: "22:00",
    // Domingo cerrado por defecto; el conductor ajusta cada día.
    closed: day === 0,
  }));
}

function rowsFromHours(
  hours: { day: number; open: string; close: string; closed: boolean }[]
): HourRow[] {
  const rows = defaultHourRows();
  for (const hour of hours) {
    const index = rows.findIndex((row) => row.day === hour.day);
    if (index >= 0) {
      rows[index] = {
        day: hour.day,
        open: hour.open,
        close: hour.close,
        closed: hour.closed,
      };
    }
  }
  return rows;
}

function dataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error("No se pudo leer la imagen. Prueba con otra."));
    image.src = src;
  });
}

/**
 * Reduce y comprime el logo a JPEG liviano (máx. ~400 KB) en el navegador,
 * igual que el resto de imágenes del CRM, para enviarlo como data URL.
 */
async function compressLogoFile(file: File): Promise<string> {
  const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
  if (!allowed.includes(file.type.toLowerCase())) {
    throw new Error("Usa una imagen JPG, PNG o WebP.");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("La imagen supera 5 MB. Elige una más liviana.");
  }
  const source = await readFileAsDataUrl(file);
  const image = await loadImage(source);

  let maxSide = 512;
  const limitBytes = MAX_LOGO_BYTES - 24 * 1024;
  for (let attempt = 0; attempt < 7; attempt += 1) {
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Tu navegador no pudo procesar la imagen.");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    const quality = Math.max(0.55, 0.88 - attempt * 0.07);
    const compressed = canvas.toDataURL("image/jpeg", quality);
    if (dataUrlBytes(compressed) <= limitBytes) return compressed;
    maxSide = Math.round(maxSide * 0.8);
  }
  throw new Error("El logo sigue pesando demasiado. Usa una imagen más simple.");
}

export function PlaceFormSheet({
  apiBase,
  editing,
  place,
  initialName,
  initialCoord,
  staff,
  onClose,
  onSaved,
  onDeleted,
}: {
  apiBase: string;
  editing: boolean;
  place: MapPlaceDTO | null;
  initialName?: string;
  initialCoord?: { lat: number; lng: number } | null;
  staff: boolean;
  onClose: () => void;
  onSaved: (place: MapPlaceDTO, created: boolean) => void;
  onDeleted?: (id: string) => void;
}) {
  const initialHours =
    place && place.hours.length > 0 ? rowsFromHours(place.hours) : defaultHourRows();
  const initialLogo = place?.logoUrl ?? "";
  const initialRemoteUrl =
    initialLogo.startsWith("http://") || initialLogo.startsWith("https://")
      ? initialLogo
      : "";

  const [name, setName] = useState(place?.name ?? initialName ?? "");
  const [category, setCategory] = useState<MapPlaceCategory>(
    place?.category ?? "TIENDA"
  );
  const [description, setDescription] = useState(place?.description ?? "");
  const [address, setAddress] = useState(place?.address ?? "");
  const [phone, setPhone] = useState(place?.phone ?? "");
  const [coord, setCoord] = useState<{ lat: number; lng: number } | null>(
    place
      ? { lat: place.latitude, lng: place.longitude }
      : initialCoord
      ? { lat: initialCoord.lat, lng: initialCoord.lng }
      : null
  );

  const [logoPreview, setLogoPreview] = useState(initialLogo);
  const [logoUrlInput, setLogoUrlInput] = useState(initialRemoteUrl);
  const [logoValue, setLogoValue] = useState(initialLogo);
  const [logoDirty, setLogoDirty] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [hoursEnabled, setHoursEnabled] = useState(
    Boolean(place && place.hours.length > 0)
  );
  const [hours, setHours] = useState<HourRow[]>(initialHours);

  const [isActive, setIsActive] = useState(place?.isActive ?? true);
  const [isVerified, setIsVerified] = useState(place?.isVerified ?? false);

  const [locBusy, setLocBusy] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const busy = saving || deleting;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving && !deleting) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [onClose, saving, deleting]);

  const outOfBounds =
    coord != null &&
    (coord.lat < IVIRGARZAMA_BOUNDS.minLat ||
      coord.lat > IVIRGARZAMA_BOUNDS.maxLat ||
      coord.lng < IVIRGARZAMA_BOUNDS.minLng ||
      coord.lng > IVIRGARZAMA_BOUNDS.maxLng);

  const updateHour = (day: number, patch: Partial<HourRow>) => {
    setHours((prev) =>
      prev.map((row) => (row.day === day ? { ...row, ...patch } : row))
    );
  };

  const handleLogoFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setLogoError(null);
    setLogoBusy(true);
    try {
      const dataUrl = await compressLogoFile(file);
      setLogoValue(dataUrl);
      setLogoPreview(dataUrl);
      setLogoUrlInput("");
      setLogoDirty(true);
    } catch (error) {
      setLogoError(
        error instanceof Error ? error.message : "No se pudo procesar el logo."
      );
    } finally {
      setLogoBusy(false);
    }
  };

  const handleLogoUrlChange = (value: string) => {
    setLogoError(null);
    setLogoUrlInput(value);
    const clean = value.trim();
    setLogoValue(clean);
    setLogoPreview(clean);
    setLogoDirty(true);
  };

  const removeLogo = () => {
    setLogoError(null);
    setLogoValue("");
    setLogoPreview("");
    setLogoUrlInput("");
    setLogoDirty(true);
  };

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocError("Este dispositivo no permite GPS en el navegador.");
      return;
    }
    setLocBusy(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocBusy(false);
        setCoord({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        });
      },
      () => {
        setLocBusy(false);
        setLocError("No se pudo obtener tu ubicación. Activa el permiso o toca el mapa.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const cleanName = name.trim().replace(/\s+/g, " ");
    if (cleanName.length < 2) {
      setFormError("Escribe el nombre del negocio o lugar.");
      return;
    }
    if (!coord) {
      setFormError("Toca el mapa para marcar la ubicación del negocio.");
      return;
    }
    if (outOfBounds) {
      setFormError("La ubicación debe estar dentro de Ivirgarzama.");
      return;
    }
    if (hoursEnabled && hours.every((row) => row.closed)) {
      setFormError("Marca al menos un día de atención o desactiva el horario.");
      return;
    }

    const payload: Record<string, unknown> = {
      name: cleanName,
      category,
      description: description.trim() || null,
      address: address.trim() || null,
      phone: phone.trim() || null,
      latitude: coord.lat,
      longitude: coord.lng,
      hours: hoursEnabled ? hours : null,
    };
    if (!editing || logoDirty) {
      payload.logoUrl = logoValue.trim() || null;
    }
    if (staff && editing) {
      payload.isActive = isActive;
      payload.isVerified = isVerified;
    }

    setSaving(true);
    try {
      const url = editing && place ? `${apiBase}/${encodeURIComponent(place.id)}` : apiBase;
      const response = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        throw new Error(data?.error || "No se pudo guardar el lugar.");
      }
      onSaved(data.place as MapPlaceDTO, !editing);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "No se pudo guardar el lugar."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!staff || !editing || !place) return;
    if (
      !window.confirm(
        `¿Eliminar "${place.name}" del mapa? Esta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    setDeleting(true);
    setFormError(null);
    try {
      const response = await fetch(`${apiBase}/${encodeURIComponent(place.id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        throw new Error(data?.error || "No se pudo eliminar el lugar.");
      }
      onDeleted?.(place.id);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "No se pudo eliminar el lugar."
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-[#2A1B2C]/55"
        aria-hidden="true"
        onClick={() => {
          if (!busy) onClose();
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="place-form-title"
        className="relative z-10 flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-[#EDE4D7] bg-[#FAF7F2] shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#EDE4D7] bg-white px-4 py-3">
          <div className="min-w-0">
            <h2
              id="place-form-title"
              className="font-display text-[18px] font-bold leading-tight text-[#2A1B2C]"
            >
              {editing ? "Editar negocio o lugar" : "Registrar negocio o lugar"}
            </h2>
            <p className="mt-0.5 text-[12px] leading-snug text-[#7A6A75]">
              {editing
                ? "Corrige los datos para que otros conductores encuentren el punto."
                : "Marca la ubicación en el mapa y agrega los datos que ayudan a llegar."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Cerrar formulario"
            className={`-mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[#7A6A75] transition-colors hover:bg-[#FAF7F2] disabled:opacity-50 ${RING}`}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            <section className="space-y-3 rounded-2xl border border-[#EDE4D7] bg-white p-4">
              <label htmlFor="place-name" className="block">
                <span className="text-[12px] font-bold text-[#2A1B2C]">
                  Nombre del negocio o lugar *
                </span>
                <input
                  id="place-name"
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={80}
                  required
                  placeholder="Ej: Panadería La Espiga, Mercado Central…"
                  className={`mt-1 ${FIELD}`}
                />
              </label>

              <label htmlFor="place-category" className="block">
                <span className="text-[12px] font-bold text-[#2A1B2C]">
                  Categoría
                </span>
                <select
                  id="place-category"
                  value={category}
                  onChange={(event) =>
                    setCategory(event.target.value as MapPlaceCategory)
                  }
                  className={`mt-1 ${FIELD}`}
                >
                  {MAP_PLACE_CATEGORIES.map((item) => (
                    <option key={item} value={item}>
                      {MAP_PLACE_CATEGORY_META[item].emoji}{" "}
                      {MAP_PLACE_CATEGORY_META[item].label}
                    </option>
                  ))}
                </select>
              </label>

              <label htmlFor="place-description" className="block">
                <span className="text-[12px] font-bold text-[#2A1B2C]">
                  Descripción breve (opcional)
                </span>
                <textarea
                  id="place-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={300}
                  rows={2}
                  placeholder="Qué vende o cómo reconocerlo al llegar…"
                  className={`mt-1 py-2.5 ${FIELD}`}
                />
              </label>

              <label htmlFor="place-address" className="block">
                <span className="text-[12px] font-bold text-[#2A1B2C]">
                  Dirección o referencia
                </span>
                <input
                  id="place-address"
                  type="text"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  maxLength={160}
                  placeholder="Ej: Av. Mortensen, frente a la plaza"
                  className={`mt-1 ${FIELD}`}
                />
              </label>

              <label htmlFor="place-phone" className="block">
                <span className="text-[12px] font-bold text-[#2A1B2C]">
                  Teléfono o WhatsApp (opcional)
                </span>
                <input
                  id="place-phone"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  maxLength={30}
                  placeholder="Ej: 71234567"
                  className={`mt-1 ${FIELD}`}
                />
              </label>
            </section>

            <section className="space-y-3 rounded-2xl border border-[#EDE4D7] bg-white p-4">
              <div>
                <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-[#2A1B2C]">
                  <MapPin className="h-4 w-4 text-[#004D2E]" aria-hidden="true" />
                  Ubicación en el mapa *
                </h3>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#7A6A75]">
                  Toca el punto exacto sobre el mapa o arrastra el pin.
                </p>
              </div>

              <PlaceLocationPicker value={coord} onChange={setCoord} />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`text-[12px] font-semibold tabular-nums ${
                    coord ? "text-[#2A1B2C]" : "text-[#7A6A75]"
                  }`}
                >
                  {coord
                    ? `${coord.lat.toFixed(6)}, ${coord.lng.toFixed(6)}`
                    : "Sin ubicación marcada"}
                </span>
                <button
                  type="button"
                  onClick={handleUseGps}
                  disabled={locBusy}
                  className={`${SECONDARY_BUTTON} ${RING}`}
                >
                  {locBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <LocateFixed
                      className="h-4 w-4 text-[#004D2E]"
                      aria-hidden="true"
                    />
                  )}
                  {locBusy ? "Buscando GPS…" : "Usar mi GPS"}
                </button>
              </div>

              {outOfBounds && (
                <p
                  role="alert"
                  className="rounded-xl border border-[#F3C9BF] bg-[#FDF0EC] px-3 py-2 text-[12px] font-semibold text-[#A22A1A]"
                >
                  La ubicación está fuera de Ivirgarzama. Mueve el pin dentro del
                  mapa.
                </p>
              )}
              {locError && (
                <p role="alert" className="text-[12px] font-semibold text-[#A22A1A]">
                  {locError}
                </p>
              )}
            </section>

            <section className="space-y-3 rounded-2xl border border-[#EDE4D7] bg-white p-4">
              <div>
                <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-[#2A1B2C]">
                  <ImageIcon className="h-4 w-4 text-[#004D2E]" aria-hidden="true" />
                  Logo del negocio (opcional)
                </h3>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#7A6A75]">
                  Se muestra en los marcadores del mapa y en la ficha del lugar.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <PlaceLogo
                  logoUrl={logoPreview || null}
                  category={category}
                  className="h-16 w-16"
                  emojiClassName="text-[26px]"
                />
                <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                  <input
                    ref={fileInputRef}
                    id="place-logo-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleLogoFile}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={logoBusy || busy}
                    className={`${SECONDARY_BUTTON} flex-1 ${RING}`}
                  >
                    {logoBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload className="h-4 w-4 text-[#004D2E]" aria-hidden="true" />
                    )}
                    {logoBusy
                      ? "Optimizando…"
                      : logoPreview
                      ? "Cambiar imagen"
                      : "Subir logo"}
                  </button>
                  {logoPreview && (
                    <button
                      type="button"
                      onClick={removeLogo}
                      disabled={logoBusy || busy}
                      className={`inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-[#F3C9BF] bg-[#FDF0EC] px-3 text-[12px] font-bold text-[#A22A1A] disabled:opacity-60 ${RING}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Quitar
                    </button>
                  )}
                </div>
              </div>

              <label htmlFor="place-logo-url" className="block">
                <span className="text-[11.5px] font-semibold text-[#7A6A75]">
                  O pega un enlace directo a la imagen (https://…)
                </span>
                <input
                  id="place-logo-url"
                  type="url"
                  inputMode="url"
                  value={logoUrlInput}
                  onChange={(event) => handleLogoUrlChange(event.target.value)}
                  maxLength={500}
                  placeholder="https://…"
                  className={`mt-1 ${FIELD}`}
                />
              </label>
              {logoError && (
                <p role="alert" className="text-[12px] font-semibold text-[#A22A1A]">
                  {logoError}
                </p>
              )}
            </section>

            <section className="space-y-3 rounded-2xl border border-[#EDE4D7] bg-white p-4">
              <button
                type="button"
                onClick={() => setHoursEnabled((prev) => !prev)}
                aria-pressed={hoursEnabled}
                className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-[#EDE4D7] bg-white px-3 text-left ${RING}`}
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-[13px] font-bold text-[#2A1B2C]">
                    <Clock3 className="h-4 w-4 text-[#004D2E]" aria-hidden="true" />
                    Horario de atención
                  </span>
                  <span className="mt-0.5 block text-[11.5px] leading-snug text-[#7A6A75]">
                    {hoursEnabled
                      ? "Marca los días que atiende y ajusta las horas."
                      : "Sin horario: se mostrará como “Horario no registrado”."}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    hoursEnabled ? "bg-[#004D2E]" : "bg-[#D8CEC4]"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                      hoursEnabled ? "translate-x-[22px]" : "translate-x-0.5"
                    }`}
                  />
                </span>
              </button>

              {hoursEnabled && (
                <div className="space-y-1.5">
                  <div
                    className="grid grid-cols-[38px_minmax(0,1fr)_minmax(0,1fr)_44px] gap-1.5 px-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-[#7A6A75]"
                    aria-hidden="true"
                  >
                    <span>Día</span>
                    <span>Abre</span>
                    <span>Cierra</span>
                    <span className="text-center">Atiende</span>
                  </div>
                  {WEEK_ORDER.map((day) => {
                    const row =
                      hours.find((item) => item.day === day) ?? {
                        day,
                        open: "08:00",
                        close: "22:00",
                        closed: true,
                      };
                    return (
                      <div
                        key={day}
                        className="grid grid-cols-[38px_minmax(0,1fr)_minmax(0,1fr)_44px] items-center gap-1.5"
                      >
                        <span className="text-[12px] font-bold text-[#2A1B2C]">
                          {SHORT_DAY_LABELS[day]}
                        </span>
                        <input
                          type="time"
                          value={row.open}
                          disabled={row.closed}
                          onChange={(event) =>
                            updateHour(day, { open: event.target.value })
                          }
                          aria-label={`Hora de apertura del ${DAY_LABELS[day]}`}
                          className={`min-h-11 min-w-0 w-full rounded-lg border border-[#EDE4D7] bg-white px-1.5 text-[12px] font-semibold text-[#2A1B2C] outline-none focus:border-[#004D2E] disabled:bg-[#FAF7F2] disabled:text-[#7A6A75] ${
                            row.closed ? "opacity-50" : ""
                          }`}
                        />
                        <input
                          type="time"
                          value={row.close}
                          disabled={row.closed}
                          onChange={(event) =>
                            updateHour(day, { close: event.target.value })
                          }
                          aria-label={`Hora de cierre del ${DAY_LABELS[day]}`}
                          className={`min-h-11 min-w-0 w-full rounded-lg border border-[#EDE4D7] bg-white px-1.5 text-[12px] font-semibold text-[#2A1B2C] outline-none focus:border-[#004D2E] disabled:bg-[#FAF7F2] disabled:text-[#7A6A75] ${
                            row.closed ? "opacity-50" : ""
                          }`}
                        />
                        <label className="flex h-11 cursor-pointer items-center justify-center rounded-lg">
                          <input
                            type="checkbox"
                            checked={!row.closed}
                            onChange={(event) =>
                              updateHour(day, { closed: !event.target.checked })
                            }
                            aria-label={`${DAY_LABELS[day]} atiende`}
                            className="h-5 w-5 accent-[#004D2E]"
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {staff && editing && place && (
              <section className="space-y-2 rounded-2xl border border-[#EDE4D7] bg-white p-4">
                <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-[#2A1B2C]">
                  <ShieldCheck
                    className="h-4 w-4 text-[#004D2E]"
                    aria-hidden="true"
                  />
                  Moderación del directorio
                </h3>
                <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-[12.5px] font-semibold text-[#2A1B2C]">
                  Visible en el mapa (activo)
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(event) => setIsActive(event.target.checked)}
                    className="h-5 w-5 accent-[#004D2E]"
                  />
                </label>
                <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-[12.5px] font-semibold text-[#2A1B2C]">
                  Verificado por TropiGO
                  <input
                    type="checkbox"
                    checked={isVerified}
                    onChange={(event) => setIsVerified(event.target.checked)}
                    className="h-5 w-5 accent-[#004D2E]"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={busy || logoBusy}
                  className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#F3C9BF] bg-[#FDF0EC] px-4 text-[13px] font-bold text-[#A22A1A] transition-colors hover:bg-[#FBE2DA] disabled:opacity-60 ${RING}`}
                >
                  {deleting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  {deleting ? "Eliminando…" : "Eliminar del directorio"}
                </button>
              </section>
            )}
          </div>

          <div className="border-t border-[#EDE4D7] bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            {formError && (
              <p
                role="alert"
                className="mb-2 rounded-xl border border-[#F3C9BF] bg-[#FDF0EC] px-3 py-2 text-[12px] font-semibold leading-snug text-[#A22A1A]"
              >
                {formError}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className={`${SECONDARY_BUTTON} ${RING}`}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy || logoBusy || locBusy || outOfBounds}
                className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] disabled:opacity-60 ${RING}`}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                {saving
                  ? "Guardando…"
                  : editing
                  ? "Guardar cambios"
                  : "Guardar en el mapa"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
