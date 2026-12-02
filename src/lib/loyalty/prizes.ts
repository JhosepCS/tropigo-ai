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
}

export const LOYALTY_PRIZES: LoyaltyPrize[] = [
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
  },
];

export function pickWeightedPrize(random: number = Math.random()): LoyaltyPrize {
  const total = LOYALTY_PRIZES.reduce((sum, prize) => sum + Math.max(0, prize.weight), 0);
  let target = Math.min(Math.max(0, random), 0.999999) * total;
  for (const prize of LOYALTY_PRIZES) {
    target -= Math.max(0, prize.weight);
    if (target < 0) return prize;
  }
  return LOYALTY_PRIZES[LOYALTY_PRIZES.length - 1];
}

export function findLoyaltyPrize(prizeId: string): LoyaltyPrize | null {
  return LOYALTY_PRIZES.find((prize) => prize.id === prizeId) || null;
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
