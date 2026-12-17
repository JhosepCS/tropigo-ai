import { NextRequest, NextResponse } from "next/server";
import {
  confirmPhoneVerification,
  normalizeAccountPhone,
  type VerificationPurpose,
} from "@/lib/accounts/verification";
import { checkRateLimit } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";

const PURPOSES: VerificationPurpose[] = ["CUSTOMER", "MERCHANT", "RIDER"];
const VERIFY_WINDOW_MS = 10 * 60 * 1000;

/**
 * POST /api/public/account/verify/confirm
 * Valida el código de 6 dígitos y marca el teléfono como verificado.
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
      scope: "verify-confirm-ip",
      req,
      limit: 20,
      windowMs: VERIFY_WINDOW_MS,
    });
    const targetLimit = checkRateLimit({
      scope: "verify-confirm-target",
      req,
      identifier: `${purpose}|${phone}`,
      limit: 10,
      windowMs: VERIFY_WINDOW_MS,
    });
    if (!ipLimit.allowed || !targetLimit.allowed) {
      const retryAfterSeconds = !ipLimit.allowed
        ? ipLimit.retryAfterSeconds
        : !targetLimit.allowed
        ? targetLimit.retryAfterSeconds
        : 60;
      return NextResponse.json(
        { error: "Demasiados intentos. Espera unos minutos y solicita un código nuevo." },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      );
    }

    const result = await confirmPhoneVerification({
      phone,
      purpose,
      code: String(body?.code || ""),
    });

    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (error: any) {
    console.error("[AccountVerifyConfirm] Error:", error);
    return NextResponse.json(
      { error: "No se pudo verificar el código. Intenta de nuevo." },
      { status: 500 }
    );
  }
}
