import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import {
  getGiftView,
  respondToGift,
} from "@/lib/orders/gift-links";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/regalo/[token]
 * Vista mínima para que la persona que recibe un regalo vea el detalle.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const limit = checkRateLimit({
      scope: "public-gift-view-ip",
      req,
      limit: 60,
      windowMs: 60 * 1000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Demasiadas consultas. Espera un momento." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }
    const { token } = await params;
    const gift = await getGiftView(token);
    if (!gift) {
      return NextResponse.json(
        { error: "Enlace de regalo no válido." },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { success: true, gift },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[GiftView] Error:", error);
    return NextResponse.json(
      { error: "No se pudo cargar el regalo." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/public/regalo/[token]
 * La persona agraciada confirma o rechaza el regalo. Rechazar no cancela el
 * pedido automáticamente: queda registrado para que el equipo lo revise.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const limit = checkRateLimit({
      scope: "public-gift-respond-ip",
      req,
      identifier: token,
      limit: 15,
      windowMs: 10 * 60 * 1000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Demasiados intentos. Espera unos minutos." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = await req.json().catch(() => ({}));
    const result = await respondToGift({
      token,
      action: body?.action,
      reason: body?.reason,
    });
    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status }
      );
    }
    return NextResponse.json(
      {
        success: true,
        alreadyResponded: Boolean(result.alreadyResponded),
        gift: result.view,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[GiftRespond] Error:", error);
    return NextResponse.json(
      { error: "No se pudo registrar tu respuesta. Intenta de nuevo." },
      { status: 500 }
    );
  }
}
