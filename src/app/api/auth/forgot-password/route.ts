import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { normalizeBolivianPhone } from "@/lib/auth/customer-auth";
import {
  PASSWORD_RESET_TTL_MINUTES,
  hashPasswordResetToken,
  sanitizeInternalPath,
} from "@/lib/auth/password-reset";
import { getAppUrl } from "@/lib/app-url";
import { WhatsAppAdapterFactory } from "@/lib/whatsapp/adapter-factory";
import crypto from "crypto";

const RESET_WINDOW_MS = 15 * 60 * 1000;
const SUPPORT_WHATSAPP = "57770679";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const identifier = typeof body?.identifier === "string" ? body.identifier : "";

    if (!identifier.trim()) {
      return NextResponse.json(
        { error: "Debes proporcionar tu correo electrónico o teléfono registrado" },
        { status: 400 }
      );
    }

    const cleanIdentifier = identifier.trim().toLowerCase();
    const phoneParsed = normalizeBolivianPhone(identifier);
    const rateKey = phoneParsed ? phoneParsed.e164 : cleanIdentifier;

    const ipLimit = checkRateLimit({
      scope: "forgot-password-ip",
      req,
      limit: 15,
      windowMs: RESET_WINDOW_MS,
    });
    const targetLimit = checkRateLimit({
      scope: "forgot-password-target",
      req,
      identifier: rateKey,
      limit: 3,
      windowMs: RESET_WINDOW_MS,
    });
    if (!ipLimit.allowed || !targetLimit.allowed) {
      const retryAfterSeconds = !ipLimit.allowed
        ? ipLimit.retryAfterSeconds
        : !targetLimit.allowed
        ? targetLimit.retryAfterSeconds
        : 60;
      return NextResponse.json(
        {
          error: `Demasiadas solicitudes. Espera ${Math.max(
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

    // Buscar primero por correo y luego por teléfono en cualquiera de sus formatos.
    let user = await prisma.user.findFirst({
      where: {
        email: { equals: cleanIdentifier, mode: "insensitive" },
        status: "ACTIVE",
      },
    });

    if (!user && phoneParsed) {
      user = await prisma.user.findFirst({
        where: {
          status: "ACTIVE",
          OR: [
            { phone: phoneParsed.e164 },
            { phone: phoneParsed.national },
            { phone: `591${phoneParsed.national}` },
            { phone: { endsWith: phoneParsed.national } },
          ],
        },
        orderBy: { createdAt: "asc" },
      });
    }

    // Mensaje genérico para prevenir enumeración de usuarios.
    const genericResponse = {
      success: true,
      message:
        `Si los datos corresponden a una cuenta registrada en TropiGO, enviaremos un enlace de recuperación por WhatsApp (vence en ${PASSWORD_RESET_TTL_MINUTES} minutos). ` +
        `Si no recibes el mensaje, escríbenos al ${SUPPORT_WHATSAPP}.`,
    };

    if (!user) {
      return NextResponse.json(genericResponse);
    }

    // Invalida tokens previos no utilizados para este usuario.
    await prisma.passwordResetToken.deleteMany({
      where: { userId: user.id },
    });

    // Genera un token criptográficamente seguro; en BD solo se guarda el hash.
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashPasswordResetToken(rawToken);
    const expiresAt = new Date(
      Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000
    );

    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        token: tokenHash,
        expiresAt,
      },
    });

    const safeFrom = sanitizeInternalPath(body?.from);
    const resetUrl =
      `${getAppUrl()}/reset-password?token=${rawToken}` +
      (safeFrom ? `&from=${encodeURIComponent(safeFrom)}` : "");

    const userPhone = normalizeBolivianPhone(user.phone);
    if (userPhone) {
      try {
        const adapter = await WhatsAppAdapterFactory.getAdapter();
        await adapter.sendMessage(
          userPhone.e164,
          `🌴 *TropiGO · Recuperar contraseña*\n\n` +
            `Recibimos una solicitud para restablecer la contraseña de tu cuenta.\n\n` +
            `Abre este enlace antes de ${PASSWORD_RESET_TTL_MINUTES} minutos:\n` +
            `${resetUrl}\n\n` +
            `Si no fuiste tú, ignora este mensaje y tu contraseña seguirá igual.`
        );
      } catch (sendError: any) {
        console.warn(
          "[ForgotPassword] No se pudo entregar el enlace por WhatsApp:",
          sendError?.message || sendError
        );
      }
    }

    // En entorno de desarrollo o local, facilitamos el enlace directo para pruebas.
    const isDev = process.env.NODE_ENV !== "production";

    // Nunca escribir tokens de recuperación en logs de producción.
    if (isDev) {
      console.log(`[TropiGO Auth] Enlace de recuperación local para ${user.email}: ${resetUrl}`);
    }

    return NextResponse.json({
      ...genericResponse,
      ...(isDev ? { debugToken: rawToken, resetUrl } : {}),
    });
  } catch (error: any) {
    console.error("Error en forgot-password:", error?.message || error);
    return NextResponse.json(
      { error: "Error al procesar la solicitud de recuperación" },
      { status: 500 }
    );
  }
}
