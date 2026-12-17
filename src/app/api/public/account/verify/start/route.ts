import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  normalizeAccountPhone,
  startPhoneVerification,
  type VerificationPurpose,
} from "@/lib/accounts/verification";
import { checkRateLimit } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";

const PURPOSES: VerificationPurpose[] = ["CUSTOMER", "MERCHANT", "RIDER"];
const VERIFY_WINDOW_MS = 10 * 60 * 1000;

function rateLimited(retryAfterSeconds: number) {
  return NextResponse.json(
    {
      error: `Demasiados códigos solicitados. Espera ${Math.max(
        1,
        Math.ceil(retryAfterSeconds / 60)
      )} minuto(s) antes de intentar de nuevo.`,
    },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
  );
}

/**
 * POST /api/public/account/verify/start
 * Envía un código de 6 dígitos por WhatsApp para verificar el teléfono
 * de una cuenta de cliente, comercio o repartidor.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const purpose = String(body?.purpose || "CUSTOMER").toUpperCase() as VerificationPurpose;

    if (!PURPOSES.includes(purpose)) {
      return NextResponse.json({ error: "Tipo de cuenta inválido." }, { status: 400 });
    }

    const phone = normalizeAccountPhone(String(body?.phone || ""));
    if (!phone) {
      return NextResponse.json(
        { error: "Escribe un número de WhatsApp válido (ej: 71234567)." },
        { status: 400 }
      );
    }

    const ipLimit = checkRateLimit({
      scope: "verify-start-ip",
      req,
      limit: 10,
      windowMs: VERIFY_WINDOW_MS,
    });
    const targetLimit = checkRateLimit({
      scope: "verify-start-target",
      req,
      identifier: `${purpose}|${phone}`,
      limit: 4,
      windowMs: VERIFY_WINDOW_MS,
    });
    if (!ipLimit.allowed) return rateLimited(ipLimit.retryAfterSeconds);
    if (!targetLimit.allowed) return rateLimited(targetLimit.retryAfterSeconds);

    if (purpose === "RIDER") {
      const rider = await prisma.rider.findFirst({ where: { phone }, select: { id: true } });
      if (!rider) {
        return NextResponse.json(
          { error: "No encontramos un repartidor con ese WhatsApp. Regístrate primero." },
          { status: 404 }
        );
      }
    }

    if (purpose === "MERCHANT") {
      const merchant = await prisma.merchant.findFirst({ where: { phone }, select: { id: true } });
      if (!merchant) {
        return NextResponse.json(
          { error: "No encontramos un comercio con ese WhatsApp. Regístralo primero." },
          { status: 404 }
        );
      }
    }

    const result = await startPhoneVerification({
      phone,
      purpose,
      name: body?.name ? String(body.name) : null,
    });

    return NextResponse.json(result, { status: result.ok ? 200 : 429 });
  } catch (error: any) {
    console.error("[AccountVerifyStart] Error:", error);
    return NextResponse.json(
      { error: "No se pudo enviar el código. Intenta de nuevo en unos minutos." },
      { status: 500 }
    );
  }
}
