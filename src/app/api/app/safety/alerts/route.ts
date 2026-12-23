import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSession } from "@/lib/auth/session";
import { createSafetyAlert } from "@/lib/safety/alerts";

export const dynamic = "force-dynamic";

/**
 * POST /api/app/safety/alerts
 * Dispara una alerta SOS o reporta un incidente desde la app, siempre ligado a
 * un pedido o viaje activo de la cuenta autenticada.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        { error: "Inicia sesión para pedir auxilio." },
        { status: 401 }
      );
    }
    if (session.role !== "CUSTOMER" || !session.customerId) {
      return NextResponse.json(
        { error: "Las alertas de seguridad son solo para cuentas de cliente." },
        { status: 403 }
      );
    }

    const limit = checkRateLimit({
      scope: "app-safety-alerts",
      req,
      identifier: session.customerId,
      limit: 8,
      windowMs: 5 * 60 * 1000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error:
            "Ya enviaste varias alertas. Si estás en peligro llama al 110 o a la Policía.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = await req.json().catch(() => ({}));
    const result = await createSafetyAlert({
      customerId: session.customerId,
      orderId: body?.orderId || null,
      rideTripId: body?.rideTripId || null,
      category: body?.category ?? "SOS",
      message: body?.message,
      latitude: body?.latitude,
      longitude: body?.longitude,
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
        duplicate: result.duplicate,
        alert: result.alert,
        message: result.duplicate
          ? "Ya tenías una alerta activa para este servicio. El equipo ya la está viendo."
          : "Alerta enviada al equipo de TropiGO. Mantén la calma y comparte tu ubicación si puedes.",
      },
      { status: result.duplicate ? 200 : 201 }
    );
  } catch (error) {
    console.error("[AppSafetyAlert] Error:", error);
    return NextResponse.json(
      { error: "No se pudo enviar la alerta. Intenta de nuevo." },
      { status: 500 }
    );
  }
}
