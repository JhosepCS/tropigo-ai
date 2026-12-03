import { prisma } from "../prisma";

/**
 * Catálogo de premios de la ruleta de fidelidad TropiGO.
 *
 * Cada premio tiene un peso; la ruleta elige uno al azar respetando esos
 * pesos. Los premios de pedido se aplican al subtotal del próximo pedido y
 * los de carrera a la próxima carrera. "Carrera rápida" es una prioridad de
 * despacho que el operador ve en la carrera.
 */
export type LoyaltyPrizeKind =
  | "ORDER_PERCENT"
  | "ORDER_FIXED"
  | "DELIVERY_FREE"
  | "RIDE_PERCENT"
  | "RIDE_FIXED"
  | "RIDE_PRIORITY";

export type LoyaltyPrizeTier = "FIRST" | "FULL";

export interface LoyaltyPrize {
  id: string;
  title: string;
  description: string;
  kind: LoyaltyPrizeKind;
  /** Porcentaje (10 = 10%) o monto en Bs. según el tipo. */
  value: number;
  /** Consumo mínimo en Bs. para premios de pedido. */
  minAmount?: number;
  weight: number;
  emoji: string;
  /** Color para el segmento de la ruleta. */
  color: string;
  /** Ruletas en las que puede salir este premio. */
  tiers: LoyaltyPrizeTier[];
}

export const LOYALTY_PRIZES: LoyaltyPrize[] = [
  {
    id: "order_5",
    title: "5% en tu próximo pedido",
    description: "Descuento del 5% en el subtotal de tu próximo pedido (mínimo Bs 15).",
    kind: "ORDER_PERCENT",
    value: 5,
    minAmount: 15,
    weight: 30,
    emoji: "🥤",
    color: "#10b981",
    tiers: ["FIRST"],
  },
  {
    id: "ride_5",
    title: "Bs 5 en tu carrera",
    description: "Bs 5 de descuento en tu próxima carrera de mototaxi.",
    kind: "RIDE_FIXED",
    value: 5,
    weight: 30,
    emoji: "🛵",
    color: "#f59e0b",
    tiers: ["FIRST"],
  },
  {
    id: "order_10",
    title: "10% en tu próximo pedido",
    description: "Descuento del 10% en el subtotal de tu próximo pedido (mínimo Bs 20).",
    kind: "ORDER_PERCENT",
    value: 10,
    minAmount: 20,
    weight: 20,
    emoji: "🍔",
    color: "#059669",
    tiers: ["FIRST", "FULL"],
  },
  {
    id: "ride_15",
    title: "15% en tu próxima carrera",
    description: "Descuento del 15% en tu próxima carrera de mototaxi.",
    kind: "RIDE_PERCENT",
    value: 15,
    weight: 18,
    emoji: "🛵",
    color: "#d97706",
    tiers: ["FULL"],
  },
  {
    id: "ride_priority",
    title: "Carrera rápida prioritaria",
    description: "Tu próxima carrera se despacha con prioridad.",
    kind: "RIDE_PRIORITY",
    value: 0,
    weight: 14,
    emoji: "⚡",
    color: "#0284c7",
    tiers: ["FULL"],
  },
  {
    id: "order_15",
    title: "Bs 15 en restaurantes",
    description: "Bs 15 de descuento en tu próximo pedido de restaurante (mínimo Bs 30).",
    kind: "ORDER_FIXED",
    value: 15,
    minAmount: 30,
    weight: 14,
    emoji: "🍽️",
    color: "#e11d48",
    tiers: ["FULL"],
  },
  {
    id: "product_20",
    title: "Producto gratis hasta Bs 20",
    description: "Bs 20 de descuento para un producto de tu próximo pedido (mínimo Bs 25).",
    kind: "ORDER_FIXED",
    value: 20,
    minAmount: 25,
    weight: 12,
    emoji: "🎁",
    color: "#7c3aed",
    tiers: ["FULL"],
  },
  {
    id: "delivery_free",
    title: "Envío gratis",
    description: "No pagas el envío de tu próximo pedido de delivery.",
    kind: "DELIVERY_FREE",
    value: 0,
    weight: 12,
    emoji: "🛍️",
    color: "#ea580c",
    tiers: ["FIRST", "FULL"],
  },
  {
    id: "ride_10",
    title: "Bs 10 en tu carrera",
    description: "Bs 10 de descuento en tu próxima carrera de mototaxi.",
    kind: "RIDE_FIXED",
    value: 10,
    weight: 10,
    emoji: "🏁",
    color: "#0d9488",
    tiers: ["FULL"],
  },
];

export const DEFAULT_LOYALTY_PRIZES: LoyaltyPrize[] = LOYALTY_PRIZES;

const PRIZES_PROVIDER_KEY = "loyalty_prizes";
const PRIZES_CACHE_TTL_MS = 15_000;

let cachedPrizes: LoyaltyPrize[] | null = null;
let cachedPrizesAt = 0;

function sanitizePrize(raw: any, index: number): LoyaltyPrize | null {
  if (!raw || typeof raw !== "object") return null;
  const title = String(raw.title || "").trim();
  if (!title) return null;

  const validKinds: LoyaltyPrizeKind[] = [
    "ORDER_PERCENT",
    "ORDER_FIXED",
    "DELIVERY_FREE",
    "RIDE_PERCENT",
    "RIDE_FIXED",
    "RIDE_PRIORITY",
  ];
  const kind: LoyaltyPrizeKind = validKinds.includes(raw.kind)
    ? raw.kind
    : "ORDER_PERCENT";

  const tiers: LoyaltyPrizeTier[] = Array.isArray(raw.tiers)
    ? raw.tiers.filter((t: any): t is LoyaltyPrizeTier => t === "FIRST" || t === "FULL")
    : [];

  const minAmountNum =
    raw.minAmount !== undefined && raw.minAmount !== null && raw.minAmount !== ""
      ? Math.max(0, Number(raw.minAmount) || 0)
      : undefined;

  return {
    id:
      String(raw.id || "")
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, "_") || `prize_${Date.now()}_${index}`,
    title: title.slice(0, 80),
    description: String(raw.description || title).trim().slice(0, 220),
    kind,
    value: Math.max(0, Number(raw.value) || 0),
    ...(minAmountNum !== undefined && minAmountNum > 0 ? { minAmount: minAmountNum } : {}),
    weight: Math.max(1, Math.round(Number(raw.weight) || 10)),
    emoji: String(raw.emoji || "🎁").trim().slice(0, 8) || "🎁",
    color: /^#[0-9a-fA-F]{6}$/.test(String(raw.color || ""))
      ? String(raw.color)
      : "#10b981",
    tiers: tiers.length > 0 ? tiers : ["FULL"],
  };
}

export async function getConfiguredLoyaltyPrizes(
  forceRefresh = false
): Promise<LoyaltyPrize[]> {
  if (
    !forceRefresh &&
    cachedPrizes &&
    Date.now() - cachedPrizesAt < PRIZES_CACHE_TTL_MS
  ) {
    return cachedPrizes;
  }

  try {
    const row = await prisma.integration.findUnique({
      where: { provider: PRIZES_PROVIDER_KEY },
      select: { settingsJson: true },
    });
    if (row?.settingsJson) {
      const parsed = JSON.parse(row.settingsJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const cleaned = parsed
          .map((item, idx) => sanitizePrize(item, idx))
          .filter((p): p is LoyaltyPrize => p !== null);
        if (cleaned.length > 0) {
          cachedPrizes = cleaned;
          cachedPrizesAt = Date.now();
          return cleaned;
        }
      }
    }
  } catch (err) {
    console.warn("[Loyalty Prizes] No se pudieron cargar premios personalizados:", err);
  }

  cachedPrizes = DEFAULT_LOYALTY_PRIZES;
  cachedPrizesAt = Date.now();
  return DEFAULT_LOYALTY_PRIZES;
}

export async function saveConfiguredLoyaltyPrizes(
  prizes: LoyaltyPrize[]
): Promise<LoyaltyPrize[]> {
  const cleaned = prizes
    .map((item, idx) => sanitizePrize(item, idx))
    .filter((p): p is LoyaltyPrize => p !== null);

  if (cleaned.length === 0) {
    throw new Error("Debe haber al menos un premio configurado en la ruleta.");
  }

  await prisma.integration.upsert({
    where: { provider: PRIZES_PROVIDER_KEY },
    update: {
      settingsJson: JSON.stringify(cleaned),
      status: "connected",
    },
    create: {
      provider: PRIZES_PROVIDER_KEY,
      name: "Premios de Ruleta TropiGO",
      status: "connected",
      settingsJson: JSON.stringify(cleaned),
    },
  });

  cachedPrizes = cleaned;
  cachedPrizesAt = Date.now();
  return cleaned;
}

export async function resetConfiguredLoyaltyPrizes(): Promise<LoyaltyPrize[]> {
  return saveConfiguredLoyaltyPrizes(DEFAULT_LOYALTY_PRIZES);
}

function getActivePrizesSync(): LoyaltyPrize[] {
  return cachedPrizes && cachedPrizes.length > 0 ? cachedPrizes : LOYALTY_PRIZES;
}

export function getLoyaltyPrizesForTier(
  tier: LoyaltyPrizeTier
): LoyaltyPrize[] {
  const pool = getActivePrizesSync().filter((prize) => prize.tiers.includes(tier));
  return pool.length > 0 ? pool : getActivePrizesSync();
}

export function pickWeightedPrize(
  tier: LoyaltyPrizeTier = "FULL",
  random: number = Math.random()
): LoyaltyPrize {
  const pool = getLoyaltyPrizesForTier(tier);
  const total = pool.reduce((sum, prize) => sum + Math.max(0, prize.weight), 0);
  let target = Math.min(Math.max(0, random), 0.999999) * total;
  for (const prize of pool) {
    target -= Math.max(0, prize.weight);
    if (target < 0) return prize;
  }
  return pool[pool.length - 1] || getActivePrizesSync()[0];
}

export function findLoyaltyPrize(prizeId: string): LoyaltyPrize | null {
  return (
    getActivePrizesSync().find((prize) => prize.id === prizeId) ||
    LOYALTY_PRIZES.find((prize) => prize.id === prizeId) ||
    null
  );
}

export function isOrderPrize(kind: string): boolean {
  return kind === "ORDER_PERCENT" || kind === "ORDER_FIXED" || kind === "DELIVERY_FREE";
}

export function isRidePrize(kind: string): boolean {
  return kind === "RIDE_PERCENT" || kind === "RIDE_FIXED" || kind === "RIDE_PRIORITY";
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Calcula el descuento del premio. Para pedidos, `subtotal` es el subtotal de
 * productos y `deliveryFee` el envío. Para carreras, `subtotal` es la tarifa.
 */
export function calculatePrizeDiscount(
  prize: LoyaltyPrize,
  subtotal: number,
  deliveryFee = 0
): number {
  const base = Math.max(0, subtotal);
  const delivery = Math.max(0, deliveryFee);

  if (prize.minAmount && base < prize.minAmount) return 0;

  switch (prize.kind) {
    case "ORDER_PERCENT":
    case "RIDE_PERCENT":
      return round2((base * prize.value) / 100);
    case "ORDER_FIXED":
    case "RIDE_FIXED":
      return round2(Math.min(prize.value, base));
    case "DELIVERY_FREE":
      return round2(delivery);
    case "RIDE_PRIORITY":
      return 0;
    default:
      return 0;
  }
}
