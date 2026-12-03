import { NextRequest, NextResponse } from "next/server";
import { spinLoyaltyPrize } from "@/lib/loyalty/service";

export const dynamic = "force-dynamic";

// Límite simple en memoria para evitar que alguien intente girar la ruleta
// muchas veces con el mismo código. El giro real ya es idempotente por tarjeta.
const attempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 12;

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_ATTEMPTS;
}

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "anon";

    if (isRateLimited(ip)) {
      return NextResponse.json(
        { error: "Demasiados intentos. Espera unos minutos y vuelve a probar." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const code = String(body?.code || "").trim();
    const tier = body?.tier === "FIRST" ? "FIRST" : "FULL";
    if (!code) {
      return NextResponse.json(
        { error: "Falta el código de la tarjeta." },
        { status: 400 }
      );
    }

    const result = await spinLoyaltyPrize(code, tier);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      claim: result.claim,
      tier: result.tier,
      prize: {
        id: result.prize.id,
        title: result.prize.title,
        description: result.prize.description,
        emoji: result.prize.emoji,
        color: result.prize.color,
      },
    });
  } catch (error: any) {
    console.error("[Loyalty] Error en /api/public/loyalty/spin:", error);
    return NextResponse.json(
      { error: "No se pudo girar la ruleta. Intenta de nuevo." },
      { status: 500 }
    );
  }
}
