/**
 * Utilidades de fecha/hora para programar pedidos y viajes en Bolivia
 * (America/La_Paz, UTC-4 todo el año, sin horario de verano).
 */

export const BOLIVIA_TIMEZONE = "America/La_Paz";
export const BOLIVIA_UTC_OFFSET = "-04:00";

/** Anticipación mínima para programar un pedido o un viaje. */
export const SCHEDULE_MIN_LEAD_MINUTES = 20;
/** Horizonte máximo de programación. */
export const SCHEDULE_MAX_DAYS = 14;
/** Un pedido PROGRAMADO pasa a RECIBIDO cuando faltan estos minutos. */
export const ORDER_ACTIVATION_LEAD_MINUTES = 20;
/** Una carrera programada se ofrece a conductores en esta ventana previa. */
export const RIDE_OFFER_LEAD_MINUTES = 30;

export type ParsedSchedule =
  | { ok: true; date: Date | null }
  | { ok: false; error: string };

/**
 * Acepta `datetime-local` sin zona (se interpreta como hora de Bolivia) o un
 * ISO 8601 con offset/Z. Devuelve `date: null` cuando no se envió nada.
 */
export function parseScheduledAt(
  raw: unknown,
  now: Date = new Date()
): ParsedSchedule {
  if (raw == null) return { ok: true, date: null };
  const value = String(raw).trim();
  if (!value) return { ok: true, date: null };

  let date: Date;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) {
    const withSeconds = value.length === 16 ? `${value}:00` : value;
    date = new Date(`${withSeconds}${BOLIVIA_UTC_OFFSET}`);
  } else {
    date = new Date(value);
  }

  if (Number.isNaN(date.getTime())) {
    return { ok: false, error: "La fecha programada no es válida." };
  }

  if (date.getTime() < now.getTime() + SCHEDULE_MIN_LEAD_MINUTES * 60_000) {
    return {
      ok: false,
      error: `Programa con al menos ${SCHEDULE_MIN_LEAD_MINUTES} minutos de anticipación.`,
    };
  }

  if (date.getTime() > now.getTime() + SCHEDULE_MAX_DAYS * 24 * 60 * 60_000) {
    return {
      ok: false,
      error: `Solo puedes programar hasta ${SCHEDULE_MAX_DAYS} días adelante.`,
    };
  }

  // Redondear a minutos para evitar segundos sueltos en la agenda.
  const rounded = new Date(Math.round(date.getTime() / 60_000) * 60_000);
  return { ok: true, date: rounded };
}

export function getBoliviaParts(date: Date = new Date()): {
  dayOfWeek: number;
  time: string;
} {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: BOLIVIA_TIMEZONE,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const weekday = parts.find((p) => p.type === "weekday")?.value || "Sun";
  const hour = Number(parts.find((p) => p.type === "hour")?.value || "0");
  const minute = parts.find((p) => p.type === "minute")?.value || "00";
  const dayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    dayOfWeek: dayMap[weekday] ?? 0,
    time: `${String(hour === 24 ? 0 : hour).padStart(2, "0")}:${minute}`,
  };
}

export function getBoliviaHour(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BOLIVIA_TIMEZONE,
    hour: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value || "0");
  return hour === 24 ? 0 : hour;
}

export function formatBoliviaDateTime(date: Date | string): string {
  const value = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(value.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("es-BO", {
      timeZone: BOLIVIA_TIMEZONE,
      weekday: "short",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(value);
  } catch {
    return value.toISOString();
  }
}

/** Indica si un pedido PROGRAMADO ya debe activarse (pasar a RECIBIDO). */
export function isOrderDueForActivation(
  scheduledFor: Date | null | undefined,
  now: Date = new Date()
): boolean {
  if (!scheduledFor) return false;
  return (
    scheduledFor.getTime() <=
    now.getTime() + ORDER_ACTIVATION_LEAD_MINUTES * 60_000
  );
}

/** Indica si una carrera programada ya puede ofrecerse a conductores. */
export function isRideOpenForOffers(
  scheduledFor: Date | null | undefined,
  now: Date = new Date()
): boolean {
  if (!scheduledFor) return true;
  return (
    scheduledFor.getTime() <=
    now.getTime() + RIDE_OFFER_LEAD_MINUTES * 60_000
  );
}
