import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  ensureVerifiedCustomerAccount,
  isValidCustomerEmail,
  issueCustomerSessionResponse,
  normalizeBolivianPhone,
  syntheticEmailForPhone,
} from "@/lib/auth/customer-auth";
import { checkRateLimit } from "@/lib/auth/rate-limit";

/**
 * Registro pendiente de verificación: se usa únicamente como respaldo cuando
 * WhatsApp y el correo SMTP automático están temporalmente no disponibles,
 * impidiendo apropiarse de cuentas o clientes ya existentes.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const name = String(body?.name || "").trim().replace(/\s+/g, " ");
    const phoneInfo = normalizeBolivianPhone(String(body?.phone || ""));
    const rawEmail = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");

    if (name.length < 2 || name.length > 80) {
      return NextResponse.json(
        { error: "Escribe tu nombre completo (mínimo 2 caracteres)." },
        { status: 400 }
      );
    }

    if (!phoneInfo) {
      return NextResponse.json(
        { error: "Ingresa un número de celular boliviano válido." },
        { status: 400 }
      );
    }

    if (rawEmail && !isValidCustomerEmail(rawEmail)) {
      return NextResponse.json(
        { error: "El formato del correo electrónico no es válido." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "La contraseña debe tener al menos 6 caracteres." },
        { status: 400 }
      );
    }

    const email = rawEmail || syntheticEmailForPhone(phoneInfo.e164);

    const pendingWindowMs = 10 * 60 * 1000;
    const ipLimit = checkRateLimit({
      scope: "register-pending-ip",
      req,
      limit: 5,
      windowMs: pendingWindowMs,
    });
    const targetLimit = checkRateLimit({
      scope: "register-pending-target",
      req,
      identifier: `${phoneInfo.e164}|${email}`,
      limit: 3,
      windowMs: pendingWindowMs,
    });
    if (!ipLimit.allowed || !targetLimit.allowed) {
      const retryAfterSeconds = !ipLimit.allowed
        ? ipLimit.retryAfterSeconds
        : !targetLimit.allowed
        ? targetLimit.retryAfterSeconds
        : 60;
      return NextResponse.json(
        { error: "Demasiados intentos de registro. Espera unos minutos antes de intentar de nuevo." },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      );
    }

    const [existingUser, existingCustomer] = await Promise.all([
      prisma.user.findFirst({
        where: {
          OR: [
            { email },
            { phone: phoneInfo.e164 },
            { phone: phoneInfo.national },
          ],
        },
        select: { id: true },
      }),
      prisma.customer.findUnique({
        where: { phone: phoneInfo.e164 },
        select: { id: true, userId: true },
      }),
    ]);

    if (existingUser || existingCustomer) {
      return NextResponse.json(
        {
          error:
            "Este celular o correo ya tiene cuenta o historial en TropiGO; para proteger tus datos debes iniciar sesión con tu contraseña o verificar por código.",
        },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const account = await ensureVerifiedCustomerAccount({
      name,
      phoneE164: phoneInfo.e164,
      email,
      passwordHash,
      authProvider: rawEmail ? "EMAIL" : "PHONE",
      verified: false,
      verifiedChannel: null,
    });

    return await issueCustomerSessionResponse(req, account);
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo guardar la cuenta" },
      { status: 500 }
    );
  }
}
