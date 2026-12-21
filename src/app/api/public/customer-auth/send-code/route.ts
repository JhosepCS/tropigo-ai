import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth/session";
import { getAppUrl } from "@/lib/app-url";
import { startPhoneVerification } from "@/lib/accounts/verification";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import {
  CustomerAuthProvider,
  getSupabaseAuthUserSnapshot,
  isValidCustomerEmail,
  normalizeBolivianPhone,
  parseVerificationMeta,
  sendSupabaseEmailOtp,
  signRegistrationDraft,
  syntheticEmailForPhone,
} from "@/lib/auth/customer-auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const mode =
      body?.mode === "VERIFY_EXISTING"
        ? "VERIFY_EXISTING"
        : body?.mode === "OTP_LOGIN"
        ? "OTP_LOGIN"
        : "REGISTER";
    const channel: "WHATSAPP" | "EMAIL" =
      body?.channel === "EMAIL" ? "EMAIL" : "WHATSAPP";
    const authProvider: CustomerAuthProvider =
      channel === "EMAIL" ? "EMAIL" : "PHONE";

    const session = mode === "VERIFY_EXISTING" ? await getSession() : null;
    if (mode === "VERIFY_EXISTING" && !session?.userId) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para verificar tu cuenta." },
        { status: 401 }
      );
    }

    let name = String(body?.name || "").trim().replace(/\s+/g, " ");
    const phoneInfo = normalizeBolivianPhone(String(body?.phone || ""));
    const rawEmail = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");

    if (!phoneInfo) {
      return NextResponse.json(
        {
          error:
            "Ingresa un número de celular boliviano válido (7 u 8 dígitos, ej. 71234567).",
        },
        { status: 400 }
      );
    }

    if (channel === "EMAIL" && !isValidCustomerEmail(rawEmail)) {
      return NextResponse.json(
        { error: "Ingresa un correo electrónico válido para enviarte el código." },
        { status: 400 }
      );
    }

    if (rawEmail && !isValidCustomerEmail(rawEmail)) {
      return NextResponse.json(
        { error: "El formato del correo electrónico no es válido." },
        { status: 400 }
      );
    }

    const email = rawEmail || syntheticEmailForPhone(phoneInfo.e164);

    const sendWindowMs = 10 * 60 * 1000;
    const ipLimit = checkRateLimit({
      scope: "customer-send-code-ip",
      req,
      limit: 20,
      windowMs: sendWindowMs,
    });
    const targetLimit = checkRateLimit({
      scope: "customer-send-code-target",
      req,
      identifier: `${phoneInfo.e164}|${email}|${mode}|${channel}`,
      limit: 5,
      windowMs: sendWindowMs,
    });
    if (!ipLimit.allowed || !targetLimit.allowed) {
      const retryAfterSeconds = !ipLimit.allowed
        ? ipLimit.retryAfterSeconds
        : !targetLimit.allowed
        ? targetLimit.retryAfterSeconds
        : 60;
      return NextResponse.json(
        {
          error: `Demasiados códigos solicitados. Espera ${Math.max(
            1,
            Math.ceil(retryAfterSeconds / 60)
          )} minuto(s) antes de intentar de nuevo.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSeconds) },
        }
      );
    }

    if (mode === "REGISTER") {
      if (name.length < 2 || name.length > 80) {
        return NextResponse.json(
          { error: "Escribe tu nombre completo (mínimo 2 caracteres)." },
          { status: 400 }
        );
      }
      if (password.length < 6) {
        return NextResponse.json(
          { error: "Crea una contraseña de al menos 6 caracteres." },
          { status: 400 }
        );
      }
    }

    const [existingByEmail, existingByPhone] = await Promise.all([
      prisma.user.findUnique({
        where: { email },
        include: { profile: true },
      }),
      prisma.user.findFirst({
        where: {
          OR: [{ phone: phoneInfo.e164 }, { phone: phoneInfo.national }],
        },
        include: { profile: true },
      }),
    ]);

    if (
      existingByEmail &&
      existingByPhone &&
      existingByEmail.id !== existingByPhone.id
    ) {
      return NextResponse.json(
        {
          error:
            "Ese correo y ese celular ya están asociados a cuentas distintas. Inicia sesión con una de ellas.",
        },
        { status: 409 }
      );
    }

    const matchedUser = existingByEmail || existingByPhone;

    if (matchedUser && matchedUser.role !== "CUSTOMER") {
      return NextResponse.json(
        {
          error:
            "Esta cuenta pertenece al equipo de TropiGO. Ingresa desde el acceso del CRM (/crm/login).",
          code: "STAFF_ACCOUNT",
        },
        { status: 403 }
      );
    }

    if (mode === "REGISTER" && matchedUser) {
      const meta = parseVerificationMeta(matchedUser.profile?.internalNotes);
      if (meta.verified) {
        return NextResponse.json(
          {
            error:
              "Ya existe una cuenta verificada con este celular o correo. Inicia sesión con tu contraseña o código rápido.",
            alreadyExists: true,
          },
          { status: 409 }
        );
      }
    }

    if (mode === "OTP_LOGIN" && !matchedUser) {
      return NextResponse.json(
        {
          error:
            "No encontramos una cuenta con ese dato. Regístrate en 'Crear cuenta y verificarme'.",
        },
        { status: 404 }
      );
    }

    if (!name) {
      name = matchedUser?.name || "Cliente TropiGO";
    }

    const passwordHash =
      password.length >= 6
        ? await bcrypt.hash(password, 10)
        : matchedUser?.password || (await bcrypt.hash(`tgo_${Date.now()}`, 10));

    const emailSnapshot =
      channel === "EMAIL" ? await getSupabaseAuthUserSnapshot(email) : null;
    const emailBaselineAt = emailSnapshot?.maxAuthAt || 0;

    const challengeToken = await signRegistrationDraft({
      name,
      phoneE164: phoneInfo.e164,
      email,
      passwordHash,
      channel,
      authProvider,
      existingUserId: session?.userId || matchedUser?.id,
      emailBaselineAt,
    });

    if (channel === "WHATSAPP") {
      // Reutilizamos el flujo oficial PhoneVerification + WhatsAppAdapterFactory
      const result = await startPhoneVerification({
        phone: phoneInfo.e164,
        purpose: "CUSTOMER",
        name,
      });

      if (!result.ok) {
        return NextResponse.json(
          {
            success: false,
            sent: false,
            retryAfterSeconds: result.retryAfterSeconds,
            error: result.error || "Espera unos segundos antes de pedir otro código.",
          },
          { status: 429 }
        );
      }

      if (!result.sent) {
        return NextResponse.json({
          success: false,
          sent: false,
          whatsappOffline: true,
          code: "WHATSAPP_OFFLINE",
          error:
            "El bot de WhatsApp está reconectando en este momento. Puedes verificarte con tu Correo electrónico o guardar tu cuenta para verificar luego.",
        });
      }

      return NextResponse.json({
        success: true,
        sent: true,
        delivery: "WHATSAPP",
        channel: "WHATSAPP",
        challengeToken,
        maskedTarget: `+591 •••• ${phoneInfo.national.slice(-4)}`,
      });
    }

    // Envío real por Correo (Supabase Auth OTP + enlace de verificación)
    const redirectTo = `${getAppUrl()}/pedir`;
    const emailResult = await sendSupabaseEmailOtp(email, redirectTo);
    if (!emailResult.ok) {
      return NextResponse.json({
        success: false,
        sent: false,
        emailFailed: true,
        code: emailResult.code || "EMAIL_SEND_FAILED",
        error: emailResult.error,
      });
    }

    await prisma.activityLog
      .create({
        data: {
          action: "CUSTOMER_OTP_SENT",
          entityName: "CustomerAuth",
          provider: "supabase_email",
          channel: "email",
          status: "success",
          detailsJson: JSON.stringify({
            email,
            mode,
          }),
        },
      })
      .catch(() => {});

    return NextResponse.json({
      success: true,
      sent: true,
      delivery: "EMAIL",
      channel: "EMAIL",
      challengeToken,
      maskedTarget: email,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo enviar el código de verificación" },
      { status: 500 }
    );
  }
}
