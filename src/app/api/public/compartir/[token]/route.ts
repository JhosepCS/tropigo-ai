import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSharedTrackingData } from "@/lib/tracking/service";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/compartir/[token]
 * Seguimiento de solo lectura para los contactos de confianza del cliente.
 * El token es aleatorio, no permite modificar nada y nunca expone el
 * teléfono del repartidor ni PIN de entrega/abordaje.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const limit = checkRateLimit({
      scope: "public-share-token-ip",
      req,
      limit: 120,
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
    const tracking = await getSharedTrackingData(token);
    if (!tracking) {
      return NextResponse.json(
        { error: "Enlace para compartir no válido o vencido." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, tracking },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[ShareTracking] Error:", error);
    return NextResponse.json(
      { error: "No se pudo cargar el seguimiento compartido." },
      { status: 500 }
    );
  }
}
