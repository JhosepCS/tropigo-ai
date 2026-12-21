import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { confirmPhoneVerification } from "@/lib/accounts/verification";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import {
  StaffAccountError,
  ensureVerifiedCustomerAccount,
  getSupabaseAuthUserSnapshot,
  issueCustomerSessionResponse,
  readRegistrationDraft,
  verifySupabaseEmailOtp,
} from "@/lib/auth/customer-auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const challengeToken = String(body?.challengeToken || "").trim();
    const mode = body?.mode === "EMAIL_LINK_STATUS" ? "EMAIL_LINK_STATUS" : "OTP";
    const code = String(body?.code || "").replace(/\D/g, "");

    const verifyLimit = checkRateLimit({
      scope: "customer-verify-code-ip",
      req,
      limit: 25,
      windowMs: 10 * 60 * 1000,
    });
    if (!verifyLimit.allowed) {
      return NextResponse.json(
        {
          error: `Demasiados intentos de verificación. Espera ${Math.max(
            1,
            Math.ceil(verifyLimit.retryAfterSeconds / 60)
          )} minuto(s) y solicita un código nuevo.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(verifyLimit.retryAfterSeconds) },
        }
      );
    }

    if (!challengeToken) {
      return NextResponse.json(
        { error: "La sesión de verificación expiró. Solicita un nuevo correo o código." },
        { status: 400 }
      );
    }

    const draft = await readRegistrationDraft(challengeToken);
    if (!draft) {
      return NextResponse.json(
        { error: "La sesión de verificación expiró. Solicita un nuevo código." },
        { status: 400 }
      );
    }

    if (mode === "EMAIL_LINK_STATUS") {
      if (draft.channel !== "EMAIL") {
        return NextResponse.json(
          { error: "Esta verificación requiere un código de WhatsApp." },
          { status: 400 }
        );
      }

      if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
        return NextResponse.json(
          {
            error:
              "Configura SUPABASE_SERVICE_ROLE_KEY o actualiza Redirect URLs en Supabase para confirmar por enlace.",
          },
          { status: 400 }
        );
      }

      const snap = await getSupabaseAuthUserSnapshot(draft.email);
      const baseline = draft.emailBaselineAt || 0;
      if (!snap || snap.maxAuthAt <= baseline) {
        return NextResponse.json(
          {
            error:
              "Aún no detectamos la confirmación en tu correo. Abre el mensaje de Supabase Auth en Gmail, pulsa 'Confirm email address' o 'Log In' y vuelve a presionar este botón.",
          },
          { status: 400 }
        );
      }
    } else {
      if (!/^\d{6}$/.test(code)) {
        return NextResponse.json(
          { error: "Ingresa el código de verificación de 6 dígitos." },
          { status: 400 }
        );
      }

      if (draft.channel === "WHATSAPP") {
        const check = await confirmPhoneVerification({
          phone: draft.phoneE164,
          purpose: "CUSTOMER",
          code,
        });
        if (!check.ok) {
          return NextResponse.json(
            {
              error:
                check.error ||
                "El código de WhatsApp no coincide. Revisa tu mensaje.",
              remainingAttempts: check.remainingAttempts,
            },
            { status: 400 }
          );
        }
      } else {
        const emailCheck = await verifySupabaseEmailOtp(draft.email, code);
        if (!emailCheck.ok) {
          // Respaldo: si el usuario ya abrió el enlace en Gmail mientras escribía, lo validamos igual.
          const snap = await getSupabaseAuthUserSnapshot(draft.email);
          const baseline = draft.emailBaselineAt || 0;
          if (!snap || snap.maxAuthAt <= baseline) {
            return NextResponse.json(
              {
                error:
                  emailCheck.error ||
                  "Código incorrecto. Si recibiste un botón en tu correo, púlsalo y luego toca 'Ya confirmé el enlace en mi correo'.",
              },
              { status: 400 }
            );
          }
        }
      }
    }

    const account = await ensureVerifiedCustomerAccount({
      name: draft.name,
      phoneE164: draft.phoneE164,
      email: draft.email,
      passwordHash: draft.passwordHash,
      authProvider: draft.authProvider,
      verified: true,
      verifiedChannel: draft.channel,
    });

    await prisma.activityLog
      .create({
        data: {
          userId: account.user.id,
          action: "CUSTOMER_VERIFIED",
          entityName: "User",
          entityId: account.user.id,
          provider: mode === "EMAIL_LINK_STATUS" ? "supabase_link" : draft.channel.toLowerCase(),
          channel: draft.channel.toLowerCase(),
          status: "success",
          detailsJson: JSON.stringify({
            phone: draft.phoneE164,
            email: draft.email,
            mode,
          }),
        },
      })
      .catch(() => {});

    return await issueCustomerSessionResponse(req, account);
  } catch (error: any) {
    const isStaffAccount = error instanceof StaffAccountError;
    return NextResponse.json(
      {
        error: error?.message || "No se pudo verificar la cuenta",
        ...(isStaffAccount ? { code: "STAFF_ACCOUNT" } : {}),
      },
      { status: isStaffAccount ? 403 : 500 }
    );
  }
}
