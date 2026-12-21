import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";
import { getSessionSecret } from "@/lib/auth/secret";
import { createSession } from "@/lib/auth/session";
import { ensureLoyaltyCode } from "@/lib/loyalty/service";
import { getActiveMetaAdapter } from "@/lib/whatsapp/meta-manager";
import { getWorkerBaseUrl } from "@/lib/whatsapp/worker-url";

const SESSION_DURATION_DAYS = 7;
const OTP_TTL_SECONDS = 60 * 10;

export type CustomerAuthProvider = "PHONE" | "EMAIL" | "GOOGLE" | "FACEBOOK";
export type VerificationChannel = "WHATSAPP" | "EMAIL" | "GOOGLE" | "FACEBOOK";

export interface CustomerVerificationMeta {
  verified: boolean;
  verifiedAt: string | null;
  verifiedChannel: VerificationChannel | null;
  authProvider: CustomerAuthProvider | null;
}

export interface OtpChallengePayload {
  purpose: "tropigo_customer_otp";
  name: string;
  phoneE164: string;
  email: string;
  passwordHash: string;
  channel: "WHATSAPP" | "EMAIL";
  authProvider: CustomerAuthProvider;
  existingUserId?: string;
  emailBaselineAt?: number;
}

export interface AuthChannelsStatus {
  whatsappConnected: boolean;
  emailEnabled: boolean;
  googleEnabled: boolean;
  facebookEnabled: boolean;
}

/**
 * Se lanza cuando un flujo de clientes intenta usar una cuenta que pertenece
 * al CRM (staff, comercio o rider). Evita tomar cuentas o emitir sesiones
 * privilegiadas desde la app de clientes.
 */
export class StaffAccountError extends Error {
  code = "STAFF_ACCOUNT" as const;
  constructor() {
    super(
      "Esta cuenta pertenece al equipo de TropiGO. Ingresa desde el acceso del CRM (/crm/login)."
    );
    this.name = "StaffAccountError";
  }
}

export function normalizeBolivianPhone(
  raw?: string | null
): { e164: string; national: string } | null {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return null;
  const national = digits.startsWith("591") ? digits.slice(3) : digits;
  if (!/^\d{7,8}$/.test(national)) return null;
  return { e164: `+591${national}`, national };
}

export function isValidEmail(raw?: string | null): boolean {
  const cleaned = String(raw || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned);
}

export function syntheticEmailForPhone(phoneE164: string): string {
  const digits = phoneE164.replace(/\D/g, "");
  return `wa.${digits}@clientes.tropigo.bo`;
}

export function isSyntheticCustomerEmail(email?: string | null): boolean {
  return /^wa\.\d+@clientes\.tropigo\.bo$/i.test(String(email || "").trim());
}

export function setCustomerSessionCookies(
  response: NextResponse,
  req: NextRequest,
  token: string
): void {
  const proto = req.headers.get("x-forwarded-proto") || "";
  const isHttps = proto === "https" || req.url.startsWith("https://");
  const maxAge = 60 * 60 * 24 * SESSION_DURATION_DAYS;

  response.cookies.set("tropigo_session", token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge,
  });

  response.cookies.set("atiende_session", token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge,
  });

  response.cookies.set("tropigo_logged_in", "true", {
    httpOnly: false,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export function parseVerificationMeta(
  internalNotes?: string | null
): CustomerVerificationMeta {
  const fallback: CustomerVerificationMeta = {
    verified: false,
    verifiedAt: null,
    verifiedChannel: null,
    authProvider: null,
  };
  if (!internalNotes) return fallback;

  try {
    const parsed = JSON.parse(internalNotes);
    if (parsed && typeof parsed === "object") {
      return {
        verified: Boolean(parsed.verified),
        verifiedAt: typeof parsed.verifiedAt === "string" ? parsed.verifiedAt : null,
        verifiedChannel:
          parsed.verifiedChannel === "WHATSAPP" ||
          parsed.verifiedChannel === "EMAIL" ||
          parsed.verifiedChannel === "GOOGLE" ||
          parsed.verifiedChannel === "FACEBOOK"
            ? parsed.verifiedChannel
            : null,
        authProvider:
          parsed.authProvider === "PHONE" ||
          parsed.authProvider === "EMAIL" ||
          parsed.authProvider === "GOOGLE" ||
          parsed.authProvider === "FACEBOOK"
            ? parsed.authProvider
            : null,
      };
    }
  } catch {
    // Si internalNotes contiene texto libre previo, lo preservamos aparte.
  }

  return fallback;
}

export function serializeVerificationMeta(
  meta: CustomerVerificationMeta,
  existingNotes?: string | null
): string {
  let base: Record<string, unknown> = {};
  if (existingNotes) {
    try {
      const parsed = JSON.parse(existingNotes);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        base = parsed;
      }
    } catch {
      base = { legacyNote: existingNotes };
    }
  }

  return JSON.stringify({
    ...base,
    verified: meta.verified,
    verifiedAt: meta.verifiedAt,
    verifiedChannel: meta.verifiedChannel,
    authProvider: meta.authProvider,
  });
}

export async function signRegistrationDraft(input: {
  name: string;
  phoneE164: string;
  email: string;
  passwordHash: string;
  channel: "WHATSAPP" | "EMAIL";
  authProvider: CustomerAuthProvider;
  existingUserId?: string;
  emailBaselineAt?: number;
}): Promise<string> {
  const payload: OtpChallengePayload = {
    purpose: "tropigo_customer_otp",
    name: input.name,
    phoneE164: input.phoneE164,
    email: input.email,
    passwordHash: input.passwordHash,
    channel: input.channel,
    authProvider: input.authProvider,
    existingUserId: input.existingUserId,
    emailBaselineAt: input.emailBaselineAt,
  };

  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${OTP_TTL_SECONDS}s`)
    .sign(getSessionSecret());
}

export async function readRegistrationDraft(
  draftToken: string
): Promise<OtpChallengePayload | null> {
  try {
    const { payload } = await jwtVerify(draftToken, getSessionSecret(), {
      algorithms: ["HS256"],
    });
    const data = payload as unknown as OtpChallengePayload;
    if (data.purpose !== "tropigo_customer_otp") return null;
    return data;
  } catch {
    return null;
  }
}

export async function ensureVerifiedCustomerAccount(input: {
  name: string;
  phoneE164: string | null;
  email: string;
  passwordHash: string;
  authProvider: CustomerAuthProvider;
  verified: boolean;
  verifiedChannel: VerificationChannel | null;
}) {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.name.trim() || "Cliente TropiGO";

  const [byEmail, byPhone] = await Promise.all([
    prisma.user.findUnique({
      where: { email: cleanEmail },
      include: { profile: true, customerProfile: true },
    }),
    input.phoneE164
      ? prisma.user.findFirst({
          where: {
            OR: [
              { phone: input.phoneE164 },
              { phone: input.phoneE164.replace("+591", "") },
            ],
          },
          include: { profile: true, customerProfile: true },
        })
      : Promise.resolve(null),
  ]);

  if (byEmail && byPhone && byEmail.id !== byPhone.id) {
    throw new Error(
      "El correo y el celular pertenecen a cuentas diferentes. Inicia sesión con tu cuenta existente."
    );
  }

  let user = byEmail || byPhone;
  // Los accesos de clientes nunca pueden reclamar, modificar ni iniciar sesión
  // con cuentas del CRM (equipo, comercios, riders). Esos roles entran por /crm/login.
  if (user && user.role !== "CUSTOMER") {
    throw new StaffAccountError();
  }
  const existingMeta = parseVerificationMeta(user?.profile?.internalNotes);

  const nextMeta: CustomerVerificationMeta = {
    verified: input.verified || existingMeta.verified,
    verifiedAt: input.verified
      ? new Date().toISOString()
      : existingMeta.verifiedAt,
    verifiedChannel: input.verified
      ? input.verifiedChannel
      : existingMeta.verifiedChannel,
    authProvider: input.authProvider || existingMeta.authProvider,
  };

  if (user) {
    const updateData: {
      name: string;
      phone?: string;
      email?: string;
      password?: string;
      status: string;
    } = {
      name: cleanName,
      status: "ACTIVE",
    };

    if (input.phoneE164 && (!user.phone || input.verified)) {
      updateData.phone = input.phoneE164;
    }
    if (!isSyntheticCustomerEmail(cleanEmail) && isSyntheticCustomerEmail(user.email)) {
      updateData.email = cleanEmail;
    }
    // Solo actualizamos la contraseña cuando la identidad fue verificada con éxito.
    if (input.verified && input.passwordHash) {
      updateData.password = input.passwordHash;
    }

    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...updateData,
        profile: {
          upsert: {
            create: {
              internalNotes: serializeVerificationMeta(nextMeta),
            },
            update: {
              internalNotes: serializeVerificationMeta(
                nextMeta,
                user.profile?.internalNotes
              ),
            },
          },
        },
      },
      include: { profile: true, customerProfile: true },
    });
  } else {
    user = await prisma.user.create({
      data: {
        email: cleanEmail,
        phone: input.phoneE164,
        password: input.passwordHash,
        name: cleanName,
        role: "CUSTOMER",
        status: "ACTIVE",
        profile: {
          create: {
            internalNotes: serializeVerificationMeta(nextMeta),
          },
        },
      },
      include: { profile: true, customerProfile: true },
    });
  }

  // Vincular o crear perfil Customer si contamos con teléfono válido
  let customer = user.customerProfile;
  if (input.phoneE164) {
    const existingCustomerByPhone = await prisma.customer.findUnique({
      where: { phone: input.phoneE164 },
    });

    if (existingCustomerByPhone) {
      // Solo enlazamos a un Customer previo existente si está sin dueño o ya pertenece al usuario,
      // y cuando la verificación fue completada (evita apropiación de puntos sin OTP).
      if (
        (!existingCustomerByPhone.userId ||
          existingCustomerByPhone.userId === user.id) &&
        (input.verified || existingCustomerByPhone.userId === user.id)
      ) {
        customer = await prisma.customer.update({
          where: { id: existingCustomerByPhone.id },
          data: {
            userId: user.id,
            name: cleanName || existingCustomerByPhone.name,
            ...(input.verified && input.verifiedChannel === "WHATSAPP"
              ? { phoneVerifiedAt: existingCustomerByPhone.phoneVerifiedAt || new Date() }
              : {}),
          },
        });
      }
    } else {
      customer = await prisma.customer.create({
        data: {
          userId: user.id,
          phone: input.phoneE164,
          name: cleanName,
          ...(input.verified && input.verifiedChannel === "WHATSAPP"
            ? { phoneVerifiedAt: new Date() }
            : {}),
        },
      });
    }
  }

  let loyaltyCode = customer?.loyaltyCode || null;
  if (customer && !loyaltyCode) {
    try {
      loyaltyCode = await ensureLoyaltyCode(customer.id);
    } catch {
      // No bloquear acceso si falla la generación del código de lealtad.
    }
  }

  return {
    user,
    customer: customer ? { ...customer, loyaltyCode } : null,
    verification: nextMeta,
  };
}

export async function getAuthChannelsStatus(): Promise<AuthChannelsStatus> {
  let whatsappConnected = false;
  let emailEnabled = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  let googleEnabled = false;
  let facebookEnabled = false;

  // 1. Estado real de WhatsApp (Meta Cloud o Baileys Worker)
  try {
    const meta = await getActiveMetaAdapter();
    if (meta) {
      whatsappConnected = true;
    } else {
      const workerBase = getWorkerBaseUrl();
      const res = await fetch(`${workerBase}/`, {
        method: "GET",
        signal: AbortSignal.timeout(1800),
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        whatsappConnected = Boolean(data?.baileysConnected);
      }
    }
  } catch {
    whatsappConnected = false;
  }

  // 2. Estado real de Supabase Auth (Email, Google, Facebook)
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (supabaseUrl && supabaseAnon) {
    try {
      const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
        headers: { apikey: supabaseAnon },
        signal: AbortSignal.timeout(1800),
        cache: "no-store",
      });
      if (res.ok) {
        const settings = await res.json();
        emailEnabled = Boolean(settings?.external?.email);
        googleEnabled = Boolean(settings?.external?.google);
        facebookEnabled = Boolean(settings?.external?.facebook);
      }
    } catch {
      // Usar valores seguros por defecto
    }
  }

  return {
    whatsappConnected,
    emailEnabled,
    googleEnabled,
    facebookEnabled,
  };
}

/**
 * Consulta la marca temporal de confirmación/acceso en Supabase Auth para detectar
 * si el cliente hizo clic en el enlace enviado a su correo (incluso cuando la
 * redirección final apunta a localhost en proyectos sin Redirect URL configurada).
 */
export async function getSupabaseAuthUserSnapshot(email: string): Promise<{
  email: string;
  emailConfirmedAt: number;
  lastSignInAt: number;
  maxAuthAt: number;
} | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRole) return null;

  const cleanEmail = email.trim().toLowerCase();
  try {
    const res = await fetch(
      `${supabaseUrl}/auth/v1/admin/users?filter=${encodeURIComponent(cleanEmail)}&per_page=10`,
      {
        headers: {
          apikey: serviceRole,
          Authorization: `Bearer ${serviceRole}`,
        },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      }
    );
    if (!res.ok) return null;

    const data = await res.json();
    const users: any[] = Array.isArray(data?.users) ? data.users : [];
    const match = users.find(
      (u) => String(u?.email || "").trim().toLowerCase() === cleanEmail
    );
    if (!match) return null;

    const confirmedAt = match.email_confirmed_at
      ? Date.parse(match.email_confirmed_at) || 0
      : 0;
    const signInAt = match.last_sign_in_at
      ? Date.parse(match.last_sign_in_at) || 0
      : 0;

    return {
      email: cleanEmail,
      emailConfirmedAt: confirmedAt,
      lastSignInAt: signInAt,
      maxAuthAt: Math.max(confirmedAt, signInAt),
    };
  } catch {
    return null;
  }
}

export async function sendSupabaseEmailOtp(
  email: string,
  redirectTo: string
): Promise<{ ok: boolean; error?: string; code?: string }> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseAnon) {
    return {
      ok: false,
      error: "Servicio de verificación por correo no configurado.",
      code: "EMAIL_NOT_CONFIGURED",
    };
  }

  try {
    const endpoint = `${supabaseUrl}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: supabaseAnon,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        create_user: true,
        email_redirect_to: redirectTo,
        data: { app: "TropiGO" },
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (res.ok) {
      return { ok: true };
    }

    const body = await res.json().catch(() => ({}));
    const rawMsg = String(body?.msg || body?.error_description || body?.error || "");
    const errorCode = String(body?.error_code || "");

    if (res.status === 429 || errorCode === "over_email_send_rate_limit") {
      return {
        ok: false,
        code: "EMAIL_RATE_LIMIT",
        error:
          "Se alcanzó el límite temporal de envíos de correo por hora. Intenta por WhatsApp o espera unos minutos.",
      };
    }

    if (errorCode === "email_address_not_authorized") {
      return {
        ok: false,
        code: "EMAIL_NOT_AUTHORIZED",
        error:
          "El correo SMTP integrado aún está restringido en Supabase. Configura SMTP personalizado o verifica por WhatsApp.",
      };
    }

    return {
      ok: false,
      code: errorCode || "EMAIL_SEND_FAILED",
      error: rawMsg || "No se pudo enviar el correo de verificación.",
    };
  } catch (error: any) {
    return {
      ok: false,
      code: "EMAIL_NETWORK_ERROR",
      error: error?.message || "Error de conexión al enviar correo.",
    };
  }
}

export async function verifySupabaseEmailOtp(
  email: string,
  token: string
): Promise<{ ok: boolean; error?: string }> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseAnon) {
    return { ok: false, error: "Servicio de correo no configurado." };
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanToken = token.trim();

  for (const type of ["email", "magiclink", "signup"] as const) {
    try {
      const res = await fetch(`${supabaseUrl}/auth/v1/verify`, {
        method: "POST",
        headers: {
          apikey: supabaseAnon,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type,
          email: cleanEmail,
          token: cleanToken,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (res.ok) {
        return { ok: true };
      }
    } catch {
      // Continuar con el siguiente tipo permitido
    }
  }

  return {
    ok: false,
    error: "El código de 6 dígitos es incorrecto o ya expiró.",
  };
}

export async function fetchSupabaseUserByAccessToken(accessToken: string): Promise<{
  email: string;
  name?: string;
  provider?: string;
} | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseAnon || !accessToken) return null;

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabaseAnon,
        Authorization: `Bearer ${accessToken}`,
      },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });

    if (!res.ok) return null;
    const user = await res.json();
    if (!user?.email) return null;

    return {
      email: String(user.email).trim().toLowerCase(),
      name:
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        String(user.email).split("@")[0],
      provider: user.app_metadata?.provider || "email",
    };
  } catch {
    return null;
  }
}

export function formatCustomerAuthUser(input: {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    role: string;
  };
  customer?: {
    id: string;
    phone: string;
    phoneVerifiedAt?: Date | null;
    loyaltyCode: string | null;
    loyaltyStamps: number;
    totalOrders: number;
    totalRides: number;
    defaultAddress: string | null;
    referencePoint: string | null;
    savedLatitude: number | null;
    savedLongitude: number | null;
  } | null;
  verification: CustomerVerificationMeta;
}) {
  const rawEmail = input.user.email || "";
  const phoneVerified = Boolean(input.customer?.phoneVerifiedAt);
  return {
    id: input.user.id,
    name: input.user.name,
    email: isSyntheticCustomerEmail(rawEmail) ? "" : rawEmail,
    phone: input.customer?.phone || input.user.phone || "",
    role: input.user.role,
    verified: input.verification.verified || phoneVerified,
    phoneVerified,
    verifiedAt:
      input.verification.verifiedAt ||
      input.customer?.phoneVerifiedAt?.toISOString() ||
      null,
    verifiedChannel:
      input.verification.verifiedChannel || (phoneVerified ? "WHATSAPP" : null),
    authProvider: input.verification.authProvider,
    customer: input.customer
      ? {
          id: input.customer.id,
          loyaltyCode: input.customer.loyaltyCode,
          loyaltyStamps: input.customer.loyaltyStamps,
          totalOrders: input.customer.totalOrders,
          totalRides: input.customer.totalRides,
          defaultAddress: input.customer.defaultAddress,
          referencePoint: input.customer.referencePoint,
          savedLatitude: input.customer.savedLatitude,
          savedLongitude: input.customer.savedLongitude,
        }
      : null,
  };
}

export async function issueCustomerSessionResponse(
  req: NextRequest,
  account: Awaited<ReturnType<typeof ensureVerifiedCustomerAccount>>
) {
  const ipAddress =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "127.0.0.1";
  const userAgent = req.headers.get("user-agent") || "TropiGO App";

  const token = await createSession(
    {
      userId: account.user.id,
      email: account.user.email,
      role: account.user.role,
      name: account.user.name,
      customerId: account.customer?.id,
    },
    { ipAddress, userAgent }
  );

  const response = NextResponse.json({
    success: true,
    token,
    user: formatCustomerAuthUser(account),
  });

  setCustomerSessionCookies(response, req, token);
  return response;
}

export { isValidEmail as isValidCustomerEmail };
