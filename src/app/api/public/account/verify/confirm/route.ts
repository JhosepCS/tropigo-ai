import { NextRequest, NextResponse } from "next/server";
import {
  confirmPhoneVerification,
  type VerificationPurpose,
} from "@/lib/accounts/verification";

export const dynamic = "force-dynamic";

const PURPOSES: VerificationPurpose[] = ["CUSTOMER", "MERCHANT", "RIDER"];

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

    const result = await confirmPhoneVerification({
      phone: String(body?.phone || ""),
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
