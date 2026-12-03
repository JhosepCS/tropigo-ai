import crypto from "crypto";
import { Prisma } from "@prisma/client";
import QRCode from "qrcode";
import { prisma } from "../prisma";
import { normalizeLoyaltyCode } from "./code";
import { getAppUrl } from "../app-url";
import {
  calculatePrizeDiscount,
  findLoyaltyPrize,
  getConfiguredLoyaltyPrizes,
  getLoyaltyPrizesForTier,
  isOrderPrize,
  isRidePrize,
  LoyaltyPrize,
  LoyaltyPrizeTier,
  pickWeightedPrize,
} from "./prizes";

export const DEFAULT_STAMPS_REQUIRED = 11;
export const DEFAULT_FIRST_PRIZE_AT = 7;
export const MIN_STAMPS_REQUIRED = 2;
export const MAX_STAMPS_REQUIRED = 50;
export const MIN_FIRST_PRIZE_AT = 2;
/** La tarjeta completa desbloquea la ruleta de premios. */
export const LOYALTY_WHEEL_ENABLED = true;
export const PRIZE_CLAIM_TTL_DAYS = 30;

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface LoyaltySettings {
  enabled: boolean;
  stampsRequired: number;
  stampsNeeded: number;
  /** Servicio en el que se activa la primera ruleta (por defecto el 7.º). */
  firstPrizeAt: number;
  /** Sellos necesarios para la primera ruleta. */
  firstStampsNeeded: number;
  rewardFreeDelivery: boolean;
  rewardDescription: string;
  businessName: string;
  businessPhone: string;
  businessAddress: string;
  currencySymbol: string;
  appUrl: string;
  countRides: boolean;
  /** Promoción de sellos dobles vigente hasta esta fecha (ISO) o null. */
  doubleStampsUntil: string | null;
  doubleStampsActive: boolean;
  /** Sellos que suma cada pedido/carrera: 1 normal, 2 en promoción. */
  stampsPerEvent: number;
}

export type LoyaltyLevel = "BRONCE" | "PLATA" | "ORO";

export interface LoyaltyHistoryItem {
  type: string;
  description: string | null;
  stampsDelta: number;
  stampsAfter: number;
  createdAt: string;
}

export interface LoyaltySummary {
  customerId: string;
  customerName: string;
  code: string;
  stamps: number;
  stampsRequired: number;
  stampsNeeded: number;
  firstPrizeAt: number;
  firstStampsNeeded: number;
  missingForFirstReward: number;
  firstRewardAvailable: boolean;
  firstWheelClaimed: boolean;
  missingForReward: number;
  rewardAvailable: boolean;
  rewardsRedeemed: number;
  totalEarned: number;
  completedOrders: number;
  completedRides: number;
  requestedRides: number;
  countRides: boolean;
  /** Número global del pedido/carrera en el que se activa el próximo premio. */
  nextRewardAtNumber: number;
  qrUrl: string;
  programEnabled: boolean;
  rewardDescription: string;
  level: LoyaltyLevel;
  levelLabel: string;
  levelEmoji: string;
  nextLevelAt: number | null;
  progressPercent: number;
  stampsPerEvent: number;
  doubleStampsActive: boolean;
  doubleStampsUntil: string | null;
  recentEvents: LoyaltyHistoryItem[];
}

export interface LoyaltyDiscount {
  applied: boolean;
  discountAmount: number;
  rewardDescription: string;
  summary: LoyaltySummary | null;
  settings: LoyaltySettings;
  /** Premio pendiente que se aplicará al confirmar el pedido. */
  claim: LoyaltyPrizeClaimView | null;
}

export interface LoyaltyPrizeClaimView {
  id: string;
  prizeId: string;
  title: string;
  description: string;
  emoji: string;
  color: string;
  kind: string;
  value: number;
  claimCode: string;
  status: string;
  expiresAt: string;
  createdAt: string;
  isOrder: boolean;
  isRide: boolean;
}

export interface LoyaltyPrizeState {
  canSpin: boolean;
  firstCanSpin: boolean;
  stamps: number;
  stampsNeeded: number;
  firstPrizeAt: number;
  firstStampsNeeded: number;
  missingForReward: number;
  missingForFirstReward: number;
  firstWheelClaimed: boolean;
  claims: LoyaltyPrizeClaimView[];
  prizes: Array<{
    id: string;
    title: string;
    description: string;
    emoji: string;
    color: string;
  }>;
  firstPrizes: Array<{
    id: string;
    title: string;
    description: string;
    emoji: string;
    color: string;
  }>;
  fullPrizes: Array<{
    id: string;
    title: string;
    description: string;
    emoji: string;
    color: string;
  }>;
}

type LoyaltyDb = Prisma.TransactionClient | typeof prisma;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function finiteNumber(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function normalizeStampsRequired(value: unknown): number {
  const parsed = Math.floor(finiteNumber(value, DEFAULT_STAMPS_REQUIRED));
  return Math.min(MAX_STAMPS_REQUIRED, Math.max(MIN_STAMPS_REQUIRED, parsed));
}

/** La primera ruleta debe quedar antes de la ruleta final. */
export function normalizeFirstPrizeAt(
  value: unknown,
  stampsRequired: number
): number {
  const parsed = Math.floor(finiteNumber(value, DEFAULT_FIRST_PRIZE_AT));
  const max = Math.max(MIN_FIRST_PRIZE_AT, stampsRequired - 1);
  return Math.min(max, Math.max(MIN_FIRST_PRIZE_AT, parsed));
}

export { getAppUrl };

function generateCodeCandidate(): string {
  const bytes = crypto.randomBytes(8);
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `TGO-${code}`;
}

/**
 * Garantiza que el cliente tenga un código público único para su QR personal.
 * El código no contiene datos personales y puede mostrarse en la tarjeta física.
 */
export async function ensureLoyaltyCode(
  customerId: string,
  db: LoyaltyDb = prisma
): Promise<string> {
  const customer = await db.customer.findUnique({
    where: { id: customerId },
    select: { id: true, loyaltyCode: true },
  });

  if (!customer) throw new Error("Cliente no encontrado.");
  if (customer.loyaltyCode) return customer.loyaltyCode;

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCodeCandidate();
    try {
      const updated = await db.customer.update({
        where: { id: customerId },
        data: { loyaltyCode: code },
        select: { loyaltyCode: true },
      });
      if (updated.loyaltyCode) return updated.loyaltyCode;
    } catch (error: any) {
      // Colisión de código: se reintenta con otro código.
      if (error?.code !== "P2002") throw error;
    }
  }

  throw new Error("No se pudo generar un código de fidelidad único.");
}

export async function getLoyaltySettings(
  db: LoyaltyDb = prisma
): Promise<LoyaltySettings> {
  await getConfiguredLoyaltyPrizes();
  const business = await db.businessProfile.findFirst({
    select: {
      name: true,
      phone: true,
      address: true,
      currencySymbol: true,
      loyaltyEnabled: true,
      loyaltyStampsRequired: true,
      loyaltyFirstPrizeAt: true,
      loyaltyRewardFreeDelivery: true,
      loyaltyRewardDescription: true,
      loyaltyCountRides: true,
      loyaltyDoubleStampsUntil: true,
    },
  });

  const stampsRequired = normalizeStampsRequired(
    business?.loyaltyStampsRequired
  );
  const firstPrizeAt = normalizeFirstPrizeAt(
    business?.loyaltyFirstPrizeAt,
    stampsRequired
  );

  const doubleStampsUntil =
    business?.loyaltyDoubleStampsUntil?.toISOString() || null;
  const doubleStampsActive = Boolean(
    business?.loyaltyDoubleStampsUntil &&
      business.loyaltyDoubleStampsUntil.getTime() > Date.now()
  );

  return {
    enabled: business?.loyaltyEnabled ?? true,
    stampsRequired,
    // Con dos ruletas, "stampsRequired" es el número de sellos de la ruleta
    // final (11.º servicio) y "firstPrizeAt" el de la primera (7.º servicio).
    stampsNeeded: Math.max(1, stampsRequired),
    firstPrizeAt,
    firstStampsNeeded: Math.max(1, firstPrizeAt),
    rewardFreeDelivery: business?.loyaltyRewardFreeDelivery ?? false,
    rewardDescription:
      business?.loyaltyRewardDescription ||
      `Ruleta de premios TropiGO`,
    businessName: business?.name || "TropiGO Ivirgarzama",
    businessPhone: business?.phone || "",
    businessAddress: business?.address || "",
    currencySymbol: business?.currencySymbol || "Bs.",
    appUrl: getAppUrl(),
    countRides: business?.loyaltyCountRides ?? true,
    doubleStampsUntil,
    doubleStampsActive,
    stampsPerEvent: doubleStampsActive ? 2 : 1,
  };
}

/**
 * Nivel de fidelidad calculado con los servicios completados (pedidos
 * entregados + carreras finalizadas). Es informativo y no altera el premio.
 */
export function getLoyaltyLevel(qualifyingEvents: number): {
  level: LoyaltyLevel;
  label: string;
  emoji: string;
  nextLevelAt: number | null;
} {
  const total = Math.max(0, Math.floor(qualifyingEvents));
  if (total >= 30) {
    return { level: "ORO", label: "Oro", emoji: "🥇", nextLevelAt: null };
  }
  if (total >= 10) {
    return { level: "PLATA", label: "Plata", emoji: "🥈", nextLevelAt: 30 };
  }
  return { level: "BRONCE", label: "Bronce", emoji: "🥉", nextLevelAt: 10 };
}

export async function getLoyaltySummary(
  customerId: string,
  db: LoyaltyDb = prisma
): Promise<LoyaltySummary> {
  const [customer, completedOrders, completedRides, recentEvents] = await Promise.all([
    db.customer.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        name: true,
        loyaltyCode: true,
        loyaltyStamps: true,
        loyaltyFirstWheelClaimed: true,
        loyaltyTotalEarned: true,
        loyaltyRewardsRedeemed: true,
        totalRides: true,
      },
    }),
    db.order.count({
      where: { customerId, status: "ENTREGADO" },
    }),
    db.rideTrip.count({
      where: { customerId, status: "FINALIZADO" },
    }),
    db.loyaltyEvent.findMany({
      where: { customerId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        type: true,
        description: true,
        stampsDelta: true,
        stampsAfter: true,
        createdAt: true,
      },
    }),
  ]);

  if (!customer) throw new Error("Cliente no encontrado.");

  const settings = await getLoyaltySettings(db);
  const code =
    customer.loyaltyCode || (await ensureLoyaltyCode(customer.id, db));
  const stamps = Math.max(0, customer.loyaltyStamps || 0);
  const missingForReward = Math.max(0, settings.stampsNeeded - stamps);
  const missingForFirstReward = Math.max(
    0,
    settings.firstStampsNeeded - stamps
  );
  const rewardAvailable = settings.enabled && stamps >= settings.stampsNeeded;
  const firstWheelClaimed = Boolean(customer.loyaltyFirstWheelClaimed);
  const firstRewardAvailable =
    settings.enabled && !firstWheelClaimed && stamps >= settings.firstStampsNeeded;
  const qualifyingEvents =
    completedOrders + (settings.countRides ? completedRides : 0);
  const levelInfo = getLoyaltyLevel(qualifyingEvents);
  const progressPercent = Math.min(
    100,
    Math.round((stamps / Math.max(1, settings.stampsNeeded)) * 100)
  );
  const missingToNextWheel =
    !firstWheelClaimed && stamps < settings.firstStampsNeeded
      ? missingForFirstReward
      : missingForReward;

  return {
    customerId: customer.id,
    customerName: customer.name || "Cliente TropiGO",
    code,
    stamps,
    stampsRequired: settings.stampsRequired,
    stampsNeeded: settings.stampsNeeded,
    firstPrizeAt: settings.firstPrizeAt,
    firstStampsNeeded: settings.firstStampsNeeded,
    missingForFirstReward,
    firstRewardAvailable,
    firstWheelClaimed,
    missingForReward,
    rewardAvailable,
    rewardsRedeemed: customer.loyaltyRewardsRedeemed || 0,
    totalEarned: customer.loyaltyTotalEarned || 0,
    completedOrders,
    completedRides,
    requestedRides: customer.totalRides || 0,
    countRides: settings.countRides,
    nextRewardAtNumber: stamps + missingToNextWheel,
    qrUrl: `${settings.appUrl}/fidelidad/${encodeURIComponent(code)}`,
    programEnabled: settings.enabled,
    rewardDescription: settings.rewardDescription,
    level: levelInfo.level,
    levelLabel: levelInfo.label,
    levelEmoji: levelInfo.emoji,
    nextLevelAt: levelInfo.nextLevelAt,
    progressPercent,
    stampsPerEvent: settings.stampsPerEvent,
    doubleStampsActive: settings.doubleStampsActive,
    doubleStampsUntil: settings.doubleStampsUntil,
    recentEvents: recentEvents.map((event) => ({
      type: event.type,
      description: event.description,
      stampsDelta: event.stampsDelta,
      stampsAfter: event.stampsAfter,
      createdAt: event.createdAt.toISOString(),
    })),
  };
}

function decoratePrizeClaim(claim: {
  id: string;
  prizeId: string;
  title: string;
  kind: string;
  value: number;
  claimCode: string;
  status: string;
  expiresAt: Date;
  createdAt: Date;
}): LoyaltyPrizeClaimView {
  const prize = findLoyaltyPrize(claim.prizeId);
  return {
    id: claim.id,
    prizeId: claim.prizeId,
    title: claim.title,
    description: prize?.description || claim.title,
    emoji: prize?.emoji || "🎁",
    color: prize?.color || "#059669",
    kind: claim.kind,
    value: claim.value,
    claimCode: claim.claimCode,
    status: claim.status,
    expiresAt: claim.expiresAt.toISOString(),
    createdAt: claim.createdAt.toISOString(),
    isOrder: isOrderPrize(claim.kind),
    isRide: isRidePrize(claim.kind),
  };
}

const ORDER_PRIZE_KINDS = ["ORDER_PERCENT", "ORDER_FIXED", "DELIVERY_FREE"];
const RIDE_PRIZE_KINDS = ["RIDE_PERCENT", "RIDE_FIXED", "RIDE_PRIORITY"];

export async function getPendingOrderPrize(
  customerId: string,
  db: LoyaltyDb = prisma
) {
  return db.loyaltyPrizeClaim.findFirst({
    where: {
      customerId,
      status: "PENDIENTE",
      kind: { in: ORDER_PRIZE_KINDS },
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function getPendingRidePrize(
  customerId: string,
  db: LoyaltyDb = prisma
) {
  return db.loyaltyPrizeClaim.findFirst({
    where: {
      customerId,
      status: "PENDIENTE",
      kind: { in: RIDE_PRIZE_KINDS },
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function getPendingPrizeClaims(
  customerId: string,
  db: LoyaltyDb = prisma
): Promise<LoyaltyPrizeClaimView[]> {
  const claims = await db.loyaltyPrizeClaim.findMany({
    where: {
      customerId,
      status: "PENDIENTE",
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "asc" },
  });
  return claims.map(decoratePrizeClaim);
}

function toPrizeOption(prize: LoyaltyPrize) {
  return {
    id: prize.id,
    title: prize.title,
    description: prize.description,
    emoji: prize.emoji,
    color: prize.color,
  };
}

export async function getLoyaltyPrizeState(
  customerId: string,
  db: LoyaltyDb = prisma
): Promise<LoyaltyPrizeState> {
  const [settings, customer, claims] = await Promise.all([
    getLoyaltySettings(db),
    db.customer.findUnique({
      where: { id: customerId },
      select: { loyaltyStamps: true, loyaltyFirstWheelClaimed: true },
    }),
    getPendingPrizeClaims(customerId, db),
  ]);

  const stamps = Math.max(0, customer?.loyaltyStamps || 0);
  const missingForReward = Math.max(0, settings.stampsNeeded - stamps);
  const missingForFirstReward = Math.max(
    0,
    settings.firstStampsNeeded - stamps
  );
  const firstWheelClaimed = Boolean(customer?.loyaltyFirstWheelClaimed);

  return {
    canSpin: settings.enabled && stamps >= settings.stampsNeeded,
    firstCanSpin:
      settings.enabled &&
      !firstWheelClaimed &&
      stamps >= settings.firstStampsNeeded,
    stamps,
    stampsNeeded: settings.stampsNeeded,
    firstPrizeAt: settings.firstPrizeAt,
    firstStampsNeeded: settings.firstStampsNeeded,
    missingForReward,
    missingForFirstReward,
    firstWheelClaimed,
    claims,
    prizes: getLoyaltyPrizesForTier("FULL").map(toPrizeOption),
    firstPrizes: getLoyaltyPrizesForTier("FIRST").map(toPrizeOption),
    fullPrizes: getLoyaltyPrizesForTier("FULL").map(toPrizeOption),
  };
}

/**
 * Calcula el descuento del premio pendiente que corresponde a una cotización.
 * La tarjeta completa ya no regala un pedido automáticamente: el cliente gira
 * la ruleta y el premio obtenido se aplica en su próximo pedido compatible.
 */
export async function getLoyaltyDiscountForQuote(
  customerId: string,
  subtotal: number,
  deliveryFee: number
): Promise<LoyaltyDiscount> {
  const settings = await getLoyaltySettings();
  const summary = await getLoyaltySummary(customerId);
  const pendingClaim = await getPendingOrderPrize(customerId);

  if (!settings.enabled || !pendingClaim) {
    return {
      applied: false,
      discountAmount: 0,
      rewardDescription: settings.rewardDescription,
      summary,
      settings,
      claim: pendingClaim ? decoratePrizeClaim(pendingClaim) : null,
    };
  }

  const prize = findLoyaltyPrize(pendingClaim.prizeId);
  const discountAmount = prize
    ? calculatePrizeDiscount(prize, subtotal, deliveryFee)
    : 0;
  const maximumDiscount = round2(Math.max(0, subtotal) + Math.max(0, deliveryFee));

  return {
    applied: discountAmount > 0,
    discountAmount: Math.min(maximumDiscount, discountAmount),
    rewardDescription: prize?.title || settings.rewardDescription,
    summary,
    settings,
    claim: decoratePrizeClaim(pendingClaim),
  };
}

function generatePrizeClaimCode(): string {
  const bytes = crypto.randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `TGO-P-${code}`;
}

async function createUniquePrizeClaim(
  tx: Prisma.TransactionClient,
  data: {
    customerId: string;
    prize: LoyaltyPrize;
    expiresAt: Date;
  }
) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const claimCode = generatePrizeClaimCode();
    try {
      return await tx.loyaltyPrizeClaim.create({
        data: {
          customerId: data.customerId,
          prizeId: data.prize.id,
          title: data.prize.title,
          kind: data.prize.kind,
          value: data.prize.value,
          claimCode,
          status: "PENDIENTE",
          expiresAt: data.expiresAt,
        },
      });
    } catch (error: any) {
      if (error?.code !== "P2002") throw error;
    }
  }
  throw new Error("No se pudo generar el código del premio.");
}

/**
 * Gira una de las dos ruletas de la tarjeta.
 *
 * - FIRST: ruleta intermedia (7.º servicio por defecto). No reinicia los
 *   sellos; solo se puede girar una vez por tarjeta.
 * - FULL: ruleta final (11.º servicio por defecto). Reinicia los sellos y
 *   vuelve a habilitar la ruleta intermedia para la siguiente tarjeta.
 *
 * La actualización condicional hace que cada ruleta sea idempotente: dos
 * peticiones simultáneas no pueden entregar dos premios por el mismo giro.
 */
export async function spinLoyaltyPrize(
  code: string,
  tier: LoyaltyPrizeTier = "FULL"
): Promise<
  | {
      ok: true;
      claim: LoyaltyPrizeClaimView;
      prize: LoyaltyPrize;
      tier: LoyaltyPrizeTier;
    }
  | { ok: false; error: string }
> {
  const normalized = normalizeLoyaltyCode(code);
  if (!normalized) {
    return { ok: false, error: "El código de la tarjeta no es válido." };
  }

  const settings = await getLoyaltySettings();
  if (!settings.enabled) {
    return { ok: false, error: "El programa de fidelidad está pausado." };
  }

  const customer = await prisma.customer.findUnique({
    where: { loyaltyCode: normalized },
    select: {
      id: true,
      loyaltyStamps: true,
      loyaltyFirstWheelClaimed: true,
    },
  });
  if (!customer) {
    return { ok: false, error: "No encontramos tu tarjeta de fidelidad." };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.customer.findUnique({
        where: { id: customer.id },
        select: {
          loyaltyStamps: true,
          loyaltyFirstWheelClaimed: true,
        },
      });
      if (!current) {
        return { ok: false as const, error: "No encontramos tu tarjeta." };
      }

      if (tier === "FIRST") {
        if (current.loyaltyFirstWheelClaimed) {
          return {
            ok: false as const,
            error: "Ya giraste tu primera ruleta. Sigue sumando para la ruleta final.",
          };
        }
        if (current.loyaltyStamps < settings.firstStampsNeeded) {
          return {
            ok: false as const,
            error: `Te faltan ${
              settings.firstStampsNeeded - current.loyaltyStamps
            } sello(s) para tu primera ruleta.`,
          };
        }

        const claimed = await tx.customer.updateMany({
          where: {
            id: customer.id,
            loyaltyFirstWheelClaimed: false,
            loyaltyStamps: { gte: settings.firstStampsNeeded },
          },
          data: {
            loyaltyFirstWheelClaimed: true,
            loyaltyRewardsRedeemed: { increment: 1 },
          },
        });

        if (claimed.count !== 1) {
          return {
            ok: false as const,
            error: "La primera ruleta ya fue girada para esta tarjeta.",
          };
        }

        const prize = pickWeightedPrize("FIRST");
        const expiresAt = new Date(
          Date.now() + PRIZE_CLAIM_TTL_DAYS * 24 * 60 * 60 * 1000
        );
        const claim = await createUniquePrizeClaim(tx, {
          customerId: customer.id,
          prize,
          expiresAt,
        });

        await tx.loyaltyEvent.create({
          data: {
            customerId: customer.id,
            type: "PRIZE_WON_FIRST",
            stampsDelta: 0,
            stampsAfter: current.loyaltyStamps,
            description: `Ruleta del servicio ${settings.firstPrizeAt} girada: ${prize.title} (${claim.claimCode})`,
          },
        });

        return { ok: true as const, claim, prize, tier };
      }

      if (current.loyaltyStamps < settings.stampsNeeded) {
        return {
          ok: false as const,
          error: "Tu tarjeta aún no está completa. Sigue sumando sellos.",
        };
      }

      // La ruleta final reinicia la tarjeta. Si el cliente aún no giró la
      // primera, la perdería: se le pide girarla antes.
      if (!current.loyaltyFirstWheelClaimed) {
        return {
          ok: false as const,
          error:
            "Primero gira tu primera ruleta; ya la tienes disponible en la tarjeta.",
        };
      }

      const claimed = await tx.customer.updateMany({
        where: {
          id: customer.id,
          loyaltyStamps: { gte: settings.stampsNeeded },
        },
        data: {
          loyaltyStamps: 0,
          loyaltyFirstWheelClaimed: false,
          loyaltyRewardsRedeemed: { increment: 1 },
        },
      });

      if (claimed.count !== 1) {
        return {
          ok: false as const,
          error: "La ruleta ya fue girada para esta tarjeta.",
        };
      }

      const prize = pickWeightedPrize("FULL");
      const expiresAt = new Date(
        Date.now() + PRIZE_CLAIM_TTL_DAYS * 24 * 60 * 60 * 1000
      );
      const claim = await createUniquePrizeClaim(tx, {
        customerId: customer.id,
        prize,
        expiresAt,
      });

      await tx.loyaltyEvent.create({
        data: {
          customerId: customer.id,
          type: "PRIZE_WON",
          stampsDelta: -current.loyaltyStamps,
          stampsAfter: 0,
          description: `Ruleta final girada: ${prize.title} (${claim.claimCode})`,
        },
      });

      return { ok: true as const, claim, prize, tier };
    }, { timeout: 15000, maxWait: 10000 });

    if (!result.ok) return result;
    return {
      ok: true,
      claim: decoratePrizeClaim(result.claim),
      prize: result.prize,
      tier: result.tier,
    };
  } catch (error: any) {
    console.error("[Loyalty] Error al girar la ruleta:", error);
    return { ok: false, error: error.message || "No se pudo girar la ruleta." };
  }
}

/**
 * Consume el premio de pedido al confirmar la orden. El descuento se recalcula
 * con el subtotal real para que nunca se aplique un monto mayor al permitido.
 */
export async function consumeOrderPrizeClaim(
  tx: Prisma.TransactionClient,
  input: {
    customerId: string;
    orderId: string;
    orderNumber: string;
    subtotal: number;
    deliveryFee: number;
  }
): Promise<{
  consumed: boolean;
  discountAmount: number;
  claim: LoyaltyPrizeClaimView | null;
  reason?: string;
}> {
  const claim = await getPendingOrderPrize(input.customerId, tx);
  if (!claim) {
    return {
      consumed: false,
      discountAmount: 0,
      claim: null,
      reason: "El premio ya fue utilizado o venció. Prepara un nuevo resumen.",
    };
  }

  const prize = findLoyaltyPrize(claim.prizeId);
  if (!prize) {
    return {
      consumed: false,
      discountAmount: 0,
      claim: decoratePrizeClaim(claim),
      reason: "El premio ya no está disponible.",
    };
  }

  const discountAmount = calculatePrizeDiscount(
    prize,
    input.subtotal,
    input.deliveryFee
  );
  if (discountAmount <= 0) {
    return {
      consumed: false,
      discountAmount: 0,
      claim: decoratePrizeClaim(claim),
      reason: `Este premio requiere un pedido mínimo de ${settingsCurrency(
        prize.minAmount || 0
      )}.`,
    };
  }

  const updated = await tx.loyaltyPrizeClaim.updateMany({
    where: { id: claim.id, status: "PENDIENTE" },
    data: {
      status: "CANJEADO",
      orderId: input.orderId,
      redeemedAt: new Date(),
    },
  });

  if (updated.count !== 1) {
    return {
      consumed: false,
      discountAmount: 0,
      claim: decoratePrizeClaim(claim),
      reason: "El premio ya fue utilizado en otro pedido.",
    };
  }

  const customer = await tx.customer.findUnique({
    where: { id: input.customerId },
    select: { loyaltyStamps: true },
  });

  await tx.loyaltyEvent.create({
    data: {
      customerId: input.customerId,
      orderId: input.orderId,
      type: "PRIZE_REDEEMED",
      stampsDelta: 0,
      stampsAfter: customer?.loyaltyStamps || 0,
      description: `Premio "${prize.title}" aplicado al pedido ${input.orderNumber}`,
    },
  });

  return {
    consumed: true,
    discountAmount,
    claim: decoratePrizeClaim(claim),
  };
}

/**
 * Consume el premio de carrera al solicitar el viaje. "Carrera prioritaria" no
 * descuenta dinero, pero queda marcada para que despacho la atienda primero.
 */
export async function consumeRidePrizeClaim(
  tx: Prisma.TransactionClient,
  input: {
    customerId: string;
    rideId: string;
    tripNumber: string;
    fareAmount: number;
  }
): Promise<{
  consumed: boolean;
  discountAmount: number;
  priority: boolean;
  claim: LoyaltyPrizeClaimView | null;
  reason?: string;
}> {
  const claim = await getPendingRidePrize(input.customerId, tx);
  if (!claim) {
    return {
      consumed: false,
      discountAmount: 0,
      priority: false,
      claim: null,
      reason: "No hay un premio de carrera pendiente.",
    };
  }

  const prize = findLoyaltyPrize(claim.prizeId);
  if (!prize) {
    return {
      consumed: false,
      discountAmount: 0,
      priority: false,
      claim: decoratePrizeClaim(claim),
      reason: "El premio ya no está disponible.",
    };
  }

  const discountAmount = calculatePrizeDiscount(prize, input.fareAmount, 0);
  const priority = prize.kind === "RIDE_PRIORITY";

  const updated = await tx.loyaltyPrizeClaim.updateMany({
    where: { id: claim.id, status: "PENDIENTE" },
    data: {
      status: "CANJEADO",
      rideId: input.rideId,
      redeemedAt: new Date(),
    },
  });

  if (updated.count !== 1) {
    return {
      consumed: false,
      discountAmount: 0,
      priority: false,
      claim: decoratePrizeClaim(claim),
      reason: "El premio ya fue utilizado en otra carrera.",
    };
  }

  const customer = await tx.customer.findUnique({
    where: { id: input.customerId },
    select: { loyaltyStamps: true },
  });

  await tx.loyaltyEvent.create({
    data: {
      customerId: input.customerId,
      rideId: input.rideId,
      type: "PRIZE_REDEEMED_RIDE",
      stampsDelta: 0,
      stampsAfter: customer?.loyaltyStamps || 0,
      description: `Premio "${prize.title}" aplicado a la carrera ${input.tripNumber}`,
    },
  });

  return {
    consumed: true,
    discountAmount,
    priority,
    claim: decoratePrizeClaim(claim),
  };
}

function settingsCurrency(amount: number): string {
  return `Bs ${amount.toFixed(0)}`;
}

/**
 * Devuelve el premio de carrera si el viaje se cancela antes de completarse.
 */
export async function restoreRidePrizeOnCancellation(
  rideId: string
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const ride = await tx.rideTrip.findUnique({
      where: { id: rideId },
      select: {
        id: true,
        tripNumber: true,
        customerId: true,
        status: true,
      },
    });

    if (!ride || ride.status !== "CANCELADO") return;

    const claim = await tx.loyaltyPrizeClaim.findFirst({
      where: {
        customerId: ride.customerId,
        rideId: ride.id,
        status: "CANJEADO",
      },
    });
    if (!claim) return;

    await tx.loyaltyPrizeClaim.update({
      where: { id: claim.id },
      data: { status: "PENDIENTE", rideId: null, redeemedAt: null },
    });

    const customer = await tx.customer.findUnique({
      where: { id: ride.customerId },
      select: { loyaltyStamps: true },
    });

    await tx.loyaltyEvent.create({
      data: {
        customerId: ride.customerId,
        rideId: ride.id,
        type: "RESTORED_RIDE",
        stampsDelta: 0,
        stampsAfter: customer?.loyaltyStamps || 0,
        description: `Premio devuelto por la cancelación de la carrera ${ride.tripNumber}`,
      },
    });
  });
}

async function hasEvent(
  tx: Prisma.TransactionClient,
  customerId: string,
  orderId: string,
  type: string
): Promise<boolean> {
  const existing = await tx.loyaltyEvent.findFirst({
    where: { customerId, orderId, type },
    select: { id: true },
  });
  return Boolean(existing);
}

/**
 * Sella el pedido al entregarse. Es idempotente por pedido.
 * - Pedido normal: suma un sello (con tope en el sello anterior al premio).
 * - Pedido con premio: el premio ya se consumió al confirmar; solo se marca
 *   el pedido como sellado para no procesarlo dos veces.
 */
export async function awardLoyaltyOnDelivery(
  tx: Prisma.TransactionClient,
  order: {
    id: string;
    orderNumber: string;
    customerId: string;
    loyaltyRewardApplied: boolean;
    loyaltyStampsAwarded: boolean;
  }
): Promise<void> {
  if (order.loyaltyStampsAwarded) return;

  const settings = await getLoyaltySettings(tx);
  if (!settings.enabled) return;

  if (order.loyaltyRewardApplied) {
    // El premio ya se consumió al confirmar el pedido (los sellos se
    // reiniciaron al girar la ruleta). Solo marcamos el pedido como sellado
    // para que no vuelva a procesarse.
    await tx.order.update({
      where: { id: order.id },
      data: { loyaltyStampsAwarded: true },
    });
    return;
  }

  if (await hasEvent(tx, order.customerId, order.id, "EARNED")) {
    await tx.order.update({
      where: { id: order.id },
      data: { loyaltyStampsAwarded: true },
    });
    return;
  }

  const customer = await tx.customer.findUnique({
    where: { id: order.customerId },
    select: { loyaltyStamps: true },
  });
  if (!customer) return;

  const previousStamps = customer.loyaltyStamps;
  const stampsToAdd = settings.stampsPerEvent;
  const newStamps = Math.min(previousStamps + stampsToAdd, settings.stampsNeeded);

  await tx.customer.update({
    where: { id: order.customerId },
    data: {
      loyaltyStamps: newStamps,
      loyaltyTotalEarned: { increment: stampsToAdd },
    },
  });

  await tx.loyaltyEvent.create({
    data: {
      customerId: order.customerId,
      orderId: order.id,
      type: "EARNED",
      stampsDelta: newStamps - previousStamps,
      stampsAfter: newStamps,
      description:
        newStamps >= settings.stampsNeeded
          ? `¡Tarjeta completa con el pedido ${order.orderNumber}! Abre tu tarjeta digital y gira la ruleta.`
          : `Sello${stampsToAdd > 1 ? "s dobles" : ""} ganado${
              stampsToAdd > 1 ? "s" : ""
            } con el pedido ${order.orderNumber}`,
    },
  });

  await tx.order.update({
    where: { id: order.id },
    data: { loyaltyStampsAwarded: true },
  });
}

/**
 * Sella una carrera de mototaxi finalizada. Es idempotente por carrera.
 * Solo suma si el programa está activo y la opción "contar carreras" está
 * habilitada en Ajustes. Al completar la tarjeta se desbloquea la ruleta.
 */
export async function awardLoyaltyOnRideCompletionById(
  rideId: string
): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      const ride = await tx.rideTrip.findUnique({
        where: { id: rideId },
        select: {
          id: true,
          tripNumber: true,
          customerId: true,
          status: true,
          loyaltyStampsAwarded: true,
        },
      });

      if (
        !ride ||
        ride.status !== "FINALIZADO" ||
        ride.loyaltyStampsAwarded
      ) {
        return;
      }

      const settings = await getLoyaltySettings(tx);
      if (!settings.enabled || !settings.countRides) return;

      const alreadyEarned = await tx.loyaltyEvent.findFirst({
        where: {
          customerId: ride.customerId,
          rideId: ride.id,
          type: "EARNED_RIDE",
        },
        select: { id: true },
      });

      if (alreadyEarned) {
        await tx.rideTrip.update({
          where: { id: ride.id },
          data: { loyaltyStampsAwarded: true },
        });
        return;
      }

      // Marca la carrera como sellada de forma condicional para evitar
      // duplicados si dos peticiones llegan al mismo tiempo.
      const claimed = await tx.rideTrip.updateMany({
        where: { id: ride.id, loyaltyStampsAwarded: false },
        data: { loyaltyStampsAwarded: true },
      });
      if (claimed.count === 0) return;

      const customer = await tx.customer.findUnique({
        where: { id: ride.customerId },
        select: { loyaltyStamps: true },
      });
      if (!customer) return;

      const previousStamps = customer.loyaltyStamps;
      const stampsToAdd = settings.stampsPerEvent;
      const newStamps = Math.min(previousStamps + stampsToAdd, settings.stampsNeeded);

      await tx.customer.update({
        where: { id: ride.customerId },
        data: {
          loyaltyStamps: newStamps,
          loyaltyTotalEarned: { increment: stampsToAdd },
        },
      });

      await tx.loyaltyEvent.create({
        data: {
          customerId: ride.customerId,
          rideId: ride.id,
          type: "EARNED_RIDE",
          stampsDelta: newStamps - previousStamps,
          stampsAfter: newStamps,
          description:
            newStamps >= settings.stampsNeeded
              ? `¡Tarjeta completa con la carrera ${ride.tripNumber}! Abre tu tarjeta digital y gira la ruleta.`
              : `Sello${stampsToAdd > 1 ? "s dobles" : ""} ganado${
                  stampsToAdd > 1 ? "s" : ""
                } con la carrera ${ride.tripNumber}`,
        },
      });
    },
    { timeout: 15000, maxWait: 10000 }
  );
}

/**
 * Si un pedido con premio se cancela antes de entregarse, devuelve los sellos
 * que habían sido reservados para que el cliente no pierda su tarjeta.
 */
export async function restoreLoyaltyOnCancellation(
  tx: Prisma.TransactionClient,
  order: {
    id: string;
    orderNumber: string;
    customerId: string;
    loyaltyRewardApplied: boolean;
  }
): Promise<void> {
  if (!order.loyaltyRewardApplied) return;
  if (await hasEvent(tx, order.customerId, order.id, "RESTORED")) return;

  // Si el pedido usó un premio de la ruleta, el premio vuelve a quedar
  // pendiente para que el cliente no lo pierda al cancelar.
  const prizeClaim = await tx.loyaltyPrizeClaim.findFirst({
    where: { customerId: order.customerId, orderId: order.id },
  });

  if (prizeClaim) {
    await tx.loyaltyPrizeClaim.update({
      where: { id: prizeClaim.id },
      data: { status: "PENDIENTE", orderId: null, redeemedAt: null },
    });

    const customer = await tx.customer.findUnique({
      where: { id: order.customerId },
      select: { loyaltyStamps: true },
    });

    await tx.loyaltyEvent.create({
      data: {
        customerId: order.customerId,
        orderId: order.id,
        type: "RESTORED",
        stampsDelta: 0,
        stampsAfter: customer?.loyaltyStamps || 0,
        description: `Premio devuelto por la cancelación del pedido ${order.orderNumber}`,
      },
    });
    return;
  }

  const settings = await getLoyaltySettings(tx);
  const reservation = await tx.loyaltyEvent.findFirst({
    where: { customerId: order.customerId, orderId: order.id, type: "RESERVED" },
    select: { stampsDelta: true },
  });

  const restoreTo = Math.max(
    0,
    reservation ? Math.abs(reservation.stampsDelta) : settings.stampsNeeded
  );

  const customer = await tx.customer.findUnique({
    where: { id: order.customerId },
    select: { loyaltyStamps: true },
  });
  if (!customer) return;

  const previousStamps = customer.loyaltyStamps;
  const newStamps = Math.min(
    settings.stampsNeeded,
    previousStamps + restoreTo
  );

  await tx.customer.update({
    where: { id: order.customerId },
    data: { loyaltyStamps: newStamps },
  });

  await tx.loyaltyEvent.create({
    data: {
      customerId: order.customerId,
      orderId: order.id,
      type: "RESTORED",
      stampsDelta: newStamps - previousStamps,
      stampsAfter: newStamps,
      description: `Sellos restaurados por la cancelación del pedido ${order.orderNumber}`,
    },
  });
}

export async function addManualStamp(
  customerId: string,
  createdBy?: string,
  note?: string
): Promise<{ ok: true; summary: LoyaltySummary } | { ok: false; error: string }> {
  try {
    const settings = await getLoyaltySettings();
    if (!settings.enabled) {
      return { ok: false, error: "El programa de fidelidad está desactivado." };
    }

    await ensureLoyaltyCode(customerId);

    const result = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findUnique({
        where: { id: customerId },
        select: { loyaltyStamps: true, name: true },
      });
      if (!customer) return { ok: false as const, error: "Cliente no encontrado." };

      if (customer.loyaltyStamps >= settings.stampsNeeded) {
        return {
          ok: false as const,
          error: "El cliente ya tiene un premio disponible. Canjéalo antes de agregar más sellos.",
        };
      }

      const newStamps = Math.min(
        settings.stampsNeeded,
        customer.loyaltyStamps + 1
      );

      await tx.customer.update({
        where: { id: customerId },
        data: {
          loyaltyStamps: newStamps,
          loyaltyTotalEarned: { increment: 1 },
        },
      });

      await tx.loyaltyEvent.create({
        data: {
          customerId,
          type: "MANUAL_STAMP",
          stampsDelta: newStamps - customer.loyaltyStamps,
          stampsAfter: newStamps,
          description:
            note?.trim() ||
            (newStamps >= settings.stampsNeeded
              ? "Sello manual: tarjeta completa, premio disponible."
              : "Sello agregado manualmente desde el CRM."),
          createdBy: createdBy || null,
        },
      });

      return { ok: true as const };
    }, { timeout: 15000, maxWait: 10000 });

    if (!result.ok) return result;
    return { ok: true, summary: await getLoyaltySummary(customerId) };
  } catch (error: any) {
    console.error("[Loyalty] Error al agregar sello manual:", error);
    return { ok: false, error: error.message || "No se pudo agregar el sello." };
  }
}

export async function redeemRewardManually(
  customerId: string,
  createdBy?: string,
  note?: string,
  tier: LoyaltyPrizeTier = "FULL"
): Promise<
  | {
      ok: true;
      summary: LoyaltySummary;
      claim: LoyaltyPrizeClaimView;
      tier: LoyaltyPrizeTier;
    }
  | { ok: false; error: string }
> {
  try {
    const settings = await getLoyaltySettings();
    if (!settings.enabled) {
      return { ok: false, error: "El programa de fidelidad está desactivado." };
    }

    const result = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findUnique({
        where: { id: customerId },
        select: {
          loyaltyStamps: true,
          loyaltyFirstWheelClaimed: true,
        },
      });
      if (!customer) return { ok: false as const, error: "Cliente no encontrado." };

      if (tier === "FIRST") {
        if (customer.loyaltyFirstWheelClaimed) {
          return {
            ok: false as const,
            error: "El cliente ya giró su primera ruleta en esta tarjeta.",
          };
        }
        if (customer.loyaltyStamps < settings.firstStampsNeeded) {
          return {
            ok: false as const,
            error: `El cliente aún no llegó a la primera ruleta. Tiene ${customer.loyaltyStamps} de ${settings.firstStampsNeeded} sellos.`,
          };
        }

        const claimed = await tx.customer.updateMany({
          where: {
            id: customerId,
            loyaltyFirstWheelClaimed: false,
            loyaltyStamps: { gte: settings.firstStampsNeeded },
          },
          data: {
            loyaltyFirstWheelClaimed: true,
            loyaltyRewardsRedeemed: { increment: 1 },
          },
        });
        if (claimed.count !== 1) {
          return {
            ok: false as const,
            error: "La primera ruleta ya fue asignada para esta tarjeta.",
          };
        }

        const prize = pickWeightedPrize("FIRST");
        const expiresAt = new Date(
          Date.now() + PRIZE_CLAIM_TTL_DAYS * 24 * 60 * 60 * 1000
        );
        const claim = await createUniquePrizeClaim(tx, {
          customerId,
          prize,
          expiresAt,
        });

        await tx.loyaltyEvent.create({
          data: {
            customerId,
            type: "PRIZE_WON_FIRST",
            stampsDelta: 0,
            stampsAfter: customer.loyaltyStamps,
            description:
              note?.trim() ||
              `Premio de la primera ruleta asignado desde el CRM: ${prize.title} (${claim.claimCode})`,
            createdBy: createdBy || null,
          },
        });

        return { ok: true as const, claim, tier };
      }

      if (customer.loyaltyStamps < settings.stampsNeeded) {
        return {
          ok: false as const,
          error: `El cliente aún no completó su tarjeta. Tiene ${customer.loyaltyStamps} de ${settings.stampsNeeded} sellos.`,
        };
      }

      if (!customer.loyaltyFirstWheelClaimed) {
        return {
          ok: false as const,
          error:
            "El cliente aún no giró su primera ruleta. Asígnale primero ese premio para que no lo pierda.",
        };
      }

      const claimed = await tx.customer.updateMany({
        where: {
          id: customerId,
          loyaltyStamps: { gte: settings.stampsNeeded },
        },
        data: {
          loyaltyStamps: 0,
          loyaltyFirstWheelClaimed: false,
          loyaltyRewardsRedeemed: { increment: 1 },
        },
      });
      if (claimed.count !== 1) {
        return {
          ok: false as const,
          error: "La ruleta final ya fue asignada para esta tarjeta.",
        };
      }

      const prize = pickWeightedPrize("FULL");
      const expiresAt = new Date(
        Date.now() + PRIZE_CLAIM_TTL_DAYS * 24 * 60 * 60 * 1000
      );
      const claim = await createUniquePrizeClaim(tx, {
        customerId,
        prize,
        expiresAt,
      });

      await tx.loyaltyEvent.create({
        data: {
          customerId,
          type: "PRIZE_WON",
          stampsDelta: -customer.loyaltyStamps,
          stampsAfter: 0,
          description:
            note?.trim() ||
            `Premio de la ruleta final asignado desde el CRM: ${prize.title} (${claim.claimCode})`,
          createdBy: createdBy || null,
        },
      });

      return { ok: true as const, claim, tier };
    }, { timeout: 15000, maxWait: 10000 });

    if (!result.ok) return result;
    return {
      ok: true,
      summary: await getLoyaltySummary(customerId),
      claim: decoratePrizeClaim(result.claim),
      tier: result.tier,
    };
  } catch (error: any) {
    console.error("[Loyalty] Error al canjear premio:", error);
    return { ok: false, error: error.message || "No se pudo canjear el premio." };
  }
}

export async function getLoyaltyCardByCode(code: string) {
  const normalized = normalizeLoyaltyCode(code);
  if (!normalized) return null;

  const customer = await prisma.customer.findUnique({
    where: { loyaltyCode: normalized },
    select: {
      id: true,
      name: true,
      loyaltyCode: true,
      loyaltyStamps: true,
      loyaltyFirstWheelClaimed: true,
      loyaltyTotalEarned: true,
      loyaltyRewardsRedeemed: true,
      totalRides: true,
      createdAt: true,
      _count: { select: { orders: true } },
    },
  });

  if (!customer) return null;

  const [settings, completedOrders, completedRides, recentEvents, prizeClaims] = await Promise.all([
    getLoyaltySettings(),
    prisma.order.count({
      where: { customerId: customer.id, status: "ENTREGADO" },
    }),
    prisma.rideTrip.count({
      where: { customerId: customer.id, status: "FINALIZADO" },
    }),
    prisma.loyaltyEvent.findMany({
      where: { customerId: customer.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        type: true,
        description: true,
        stampsDelta: true,
        stampsAfter: true,
        createdAt: true,
      },
    }),
    getPendingPrizeClaims(customer.id),
  ]);

  const stamps = Math.max(0, customer.loyaltyStamps);
  const missingForReward = Math.max(0, settings.stampsNeeded - stamps);
  const missingForFirstReward = Math.max(
    0,
    settings.firstStampsNeeded - stamps
  );
  const firstWheelClaimed = Boolean(customer.loyaltyFirstWheelClaimed);
  const rewardAvailable = settings.enabled && stamps >= settings.stampsNeeded;
  const firstRewardAvailable =
    settings.enabled && !firstWheelClaimed && stamps >= settings.firstStampsNeeded;
  const canSpin = rewardAvailable;
  const qualifyingEvents =
    completedOrders + (settings.countRides ? completedRides : 0);
  const levelInfo = getLoyaltyLevel(qualifyingEvents);
  const missingToNextWheel =
    !firstWheelClaimed && stamps < settings.firstStampsNeeded
      ? missingForFirstReward
      : missingForReward;

  return {
    code: customer.loyaltyCode || normalized,
    displayName: maskCustomerName(customer.name),
    stamps,
    stampsRequired: settings.stampsRequired,
    stampsNeeded: settings.stampsNeeded,
    firstPrizeAt: settings.firstPrizeAt,
    firstStampsNeeded: settings.firstStampsNeeded,
    missingForFirstReward,
    firstRewardAvailable,
    firstWheelClaimed,
    missingForReward,
    rewardAvailable,
    canSpin,
    prizeClaims,
    prizes: getLoyaltyPrizesForTier("FULL").map(toPrizeOption),
    firstPrizes: getLoyaltyPrizesForTier("FIRST").map(toPrizeOption),
    fullPrizes: getLoyaltyPrizesForTier("FULL").map(toPrizeOption),
    rewardsRedeemed: customer.loyaltyRewardsRedeemed,
    totalEarned: customer.loyaltyTotalEarned,
    totalOrders: customer._count.orders,
    completedOrders,
    completedRides,
    requestedRides: customer.totalRides,
    countRides: settings.countRides,
    nextRewardAtNumber: stamps + missingToNextWheel,
    memberSince: customer.createdAt,
    level: levelInfo.level,
    levelLabel: levelInfo.label,
    levelEmoji: levelInfo.emoji,
    nextLevelAt: levelInfo.nextLevelAt,
    stampsPerEvent: settings.stampsPerEvent,
    doubleStampsActive: settings.doubleStampsActive,
    doubleStampsUntil: settings.doubleStampsUntil,
    recentEvents: recentEvents.map((event) => ({
      type: event.type,
      description: event.description,
      stampsDelta: event.stampsDelta,
      stampsAfter: event.stampsAfter,
      createdAt: event.createdAt.toISOString(),
    })),
    settings,
  };
}

export function maskCustomerName(name?: string | null): string {
  const clean = String(name || "").trim();
  if (!clean) return "Cliente TropiGO";
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1].charAt(0).toUpperCase()}.`;
}

export async function buildLoyaltyQrDataUrl(code: string): Promise<string> {
  const url = `${getAppUrl()}/fidelidad/${encodeURIComponent(code)}`;
  return QRCode.toDataURL(url, {
    width: 640,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#064E3B", light: "#FFFFFF" },
  });
}
