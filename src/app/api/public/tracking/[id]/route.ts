import { NextRequest, NextResponse } from "next/server";
import { getTrackingData } from "@/lib/tracking/service";
import { checkRateLimit } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/tracking/[id]
 * Seguimiento con mapa para el enlace privado del pedido o carrera.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const trackingLimit = checkRateLimit({
      scope: "public-tracking-id-ip",
      req,
      limit: 240,
      windowMs: 60 * 1000,
    });
    if (!trackingLimit.allowed) {
      return NextResponse.json(
        { error: "Demasiadas consultas. Espera un momento." },
        {
          status: 429,
          headers: { "Retry-After": String(trackingLimit.retryAfterSeconds) },
        }
      );
    }

    const { id } = await params;
    const data = await getTrackingData(id);

    if (!data) {
      return NextResponse.json(
        { error: "Seguimiento no encontrado." },
        { status: 404 }
      );
    }

    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[Tracking] Error:", error);
    return NextResponse.json(
      { error: "No se pudo cargar el seguimiento." },
      { status: 500 }
    );
  }
}
