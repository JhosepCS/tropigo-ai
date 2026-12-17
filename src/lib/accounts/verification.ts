import { createHash, randomInt } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { normalizeCustomerPhone } from "@/lib/orders/order-service";
import { WhatsAppAdapterFactory } from "@/lib/whatsapp/adapter-factory";
import { getSessionSecretString } from "@/lib/auth/secret";

export type VerificationPurpose = "CUSTOMER" | "MERCHANT" | "RIDER";

const CODE_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 45;
const MAX_ATTEMPTS = 5;

function hashCode(phone: string, purpose: string, code: string): string {
  const secret = getSessionSecretString();
  return createHash("sha256")
    .update(`${phone}:${purpose}:${code}:${secret}`)
    .digest("hex");
}

export function normalizeAccountPhone(phone: string): string {
  return normalizeCustomerPhone(phone).e164;
}

function purposeLabel(purpose: VerificationPurpose): string {
  if (purpose === "MERCHANT") return "tu comercio";
  if (purpose === "RIDER") return "tu cuenta de repartidor";
  return "tu cuenta de cliente";
}

export interface StartVerificationResult {
  ok: boolean;
  sent: boolean;
  phone: string;
  expiresAt?: string;
  retryAfterSeconds?: number;
  error?: string;
  /** Solo en desarrollo local para probar el flujo sin WhatsApp. */
  devCode?: string;
}

/**
 * Genera un código de 6 dígitos, lo guarda hasheado y lo envía por WhatsApp.
 * Nunca devuelve el código al cliente: solo confirma que se envió.
 */
export async function startPhoneVerification(input: {
  phone: string;
  purpose: VerificationPurpose;
  name?: string | null;
}): Promise<StartVerificationResult> {
  const phone = normalizeAccountPhone(input.phone);
  if (!phone) {
    return {
      ok: false,
      sent: false,
      phone: "",
      error: "Escribe un número de WhatsApp válido (ej: 71234567).",
    };
  }

  const last = await prisma.phoneVerification.findFirst({
    where: { phone, purpose: input.purpose },
    orderBy: { createdAt: "desc" },
  });

  if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_SECONDS * 1000) {
    const retryAfterSeconds = Math.ceil(
      (RESEND_COOLDOWN_SECONDS * 1000 - (Date.now() - last.createdAt.getTime())) / 1000
    );
    return {
      ok: false,
      sent: false,
      phone,
      retryAfterSeconds,
      error: `Espera ${retryAfterSeconds} s antes de pedir otro código.`,
    };
  }

  // Invalida códigos anteriores de este teléfono y propósito.
  await prisma.phoneVerification.updateMany({
    where: { phone, purpose: input.purpose, consumedAt: null },
    data: { consumedAt: new Date() },
  });

  const code = String(randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000);

  await prisma.phoneVerification.create({
    data: {
      phone,
      purpose: input.purpose,
      codeHash: hashCode(phone, input.purpose, code),
      expiresAt,
    },
  });

  // Para clientes, deja creado/actualizado el perfil desde ya (sin verificar).
  if (input.purpose === "CUSTOMER") {
    await prisma.customer.upsert({
      where: { phone },
      update: input.name?.trim() ? { name: input.name.trim() } : {},
      create: { phone, name: input.name?.trim() || null },
    });
  }

  let sent = false;
  try {
    const adapter = await WhatsAppAdapterFactory.getAdapter();
    await adapter.sendMessage(
      phone,
      `🌴 *TropiGO* · Código para ${purposeLabel(input.purpose)}\n\n` +
        `*${code}*\n\n` +
        `Vence en ${CODE_TTL_MINUTES} minutos. Si no solicitaste este código, ignora el mensaje.`
    );
    sent = true;
  } catch (error: any) {
    console.warn(
      "[Verification] No se pudo enviar el código por WhatsApp:",
      error?.message || error
    );
  }

  return {
    ok: true,
    sent,
    phone,
    expiresAt: expiresAt.toISOString(),
    ...(process.env.NODE_ENV !== "production" ? { devCode: code } : {}),
  };
}

export interface ConfirmVerificationResult {
  ok: boolean;
  phone: string;
  error?: string;
  remainingAttempts?: number;
}

/**
 * Valida el código y marca el teléfono como verificado en la cuenta.
 */
export async function confirmPhoneVerification(input: {
  phone: string;
  purpose: VerificationPurpose;
  code: string;
}): Promise<ConfirmVerificationResult> {
  const phone = normalizeAccountPhone(input.phone);
  const code = String(input.code || "").replace(/\D/g, "");

  if (!phone) {
    return { ok: false, phone: "", error: "Teléfono inválido." };
  }
  if (code.length !== 6) {
    return { ok: false, phone, error: "El código debe tener 6 dígitos." };
  }

  const record = await prisma.phoneVerification.findFirst({
    where: { phone, purpose: input.purpose, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    return {
      ok: false,
      phone,
      error: "No hay un código pendiente. Pide uno nuevo.",
    };
  }

  if (record.expiresAt.getTime() < Date.now()) {
    return {
      ok: false,
      phone,
      error: "El código venció. Pide uno nuevo.",
    };
  }

  if (record.attempts >= MAX_ATTEMPTS) {
    return {
      ok: false,
      phone,
      error: "Demasiados intentos. Pide un código nuevo.",
    };
  }

  const matches = hashCode(phone, input.purpose, code) === record.codeHash;

  if (!matches) {
    const updated = await prisma.phoneVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    return {
      ok: false,
      phone,
      error: "Código incorrecto.",
      remainingAttempts: Math.max(0, MAX_ATTEMPTS - updated.attempts),
    };
  }

  await prisma.phoneVerification.update({
    where: { id: record.id },
    data: { consumedAt: new Date() },
  });

  const now = new Date();
  if (input.purpose === "CUSTOMER") {
    await prisma.customer.updateMany({
      where: { phone },
      data: { phoneVerifiedAt: now },
    });
  } else if (input.purpose === "MERCHANT") {
    await prisma.merchant.updateMany({
      where: { phone },
      data: { phoneVerifiedAt: now },
    });
    await prisma.merchant.updateMany({
      where: { phone, verificationStatus: "PENDIENTE" },
      data: { verificationStatus: "EN_REVISION" },
    });
  } else {
    await prisma.rider.updateMany({
      where: { phone },
      data: { phoneVerifiedAt: now },
    });
  }

  return { ok: true, phone };
}

export function verificationBadge(status?: string | null): {
  label: string;
  tone: "verified" | "pending" | "rejected";
} {
  if (status === "VERIFICADO" || status === "ACTIVO") {
    return { label: "Verificado", tone: "verified" };
  }
  if (status === "RECHAZADO" || status === "SUSPENDIDO") {
    return { label: status === "RECHAZADO" ? "Rechazado" : "Suspendido", tone: "rejected" };
  }
  return { label: "Verificación pendiente", tone: "pending" };
}
