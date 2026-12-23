import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSession } from "@/lib/auth/session";
import { getCustomerSafetyContext } from "@/lib/safety/alerts";
import { MAX_TRUSTED_CONTACTS } from "@/lib/safety/contacts";

export const dynamic = "force-dynamic";

/**
 * GET /api/app/safety/context
 * Servicios activos, botón SOS disponible, contactos de confianza y alertas
 * recientes del cliente autenticado en la app.
 */
export async function GET(req: NextRequest) {
  try {
    const limit = checkRateLimit({
      scope: "app-safety-context-ip",
      req,
      limit: 90,
      windowMs: 60 * 1000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Demasiadas consultas. Espera un momento." },
        { status: 429 }
      );
    }

    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        { error: "Inicia sesión para usar tus herramientas de seguridad." },
        { status: 401 }
      );
    }
    if (session.role !== "CUSTOMER" || !session.customerId) {
      return NextResponse.json(
        { error: "Esta función es solo para cuentas de cliente." },
        { status: 403 }
      );
    }

    const context = await getCustomerSafetyContext(session.customerId);
    return NextResponse.json(
      {
        success: true,
        ...context,
        maxContacts: MAX_TRUSTED_CONTACTS,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[AppSafetyContext] Error:", error);
    return NextResponse.json(
      { error: "No se pudo cargar tu contexto de seguridad." },
      { status: 500 }
    );
  }
}
