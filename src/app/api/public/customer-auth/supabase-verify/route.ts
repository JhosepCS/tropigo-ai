import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  CustomerAuthProvider,
  VerificationChannel,
  ensureVerifiedCustomerAccount,
  fetchSupabaseUserByAccessToken,
  issueCustomerSessionResponse,
  normalizeBolivianPhone,
} from "@/lib/auth/customer-auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const accessToken = String(body?.accessToken || "").trim();
    const pendingName = String(body?.name || "").trim();
    const pendingPhone = normalizeBolivianPhone(String(body?.phone || ""));
    const pendingPassword = String(body?.password || "");

    if (!accessToken) {
      return NextResponse.json(
        { error: "Falta el token de verificación." },
        { status: 400 }
      );
    }

    const supaUser = await fetchSupabaseUserByAccessToken(accessToken);
    if (!supaUser) {
      return NextResponse.json(
        { error: "El enlace o sesión de verificación expiró o es inválido." },
        { status: 401 }
      );
    }

    const providerRaw = String(supaUser.provider || "email").toUpperCase();
    const verifiedChannel: VerificationChannel =
      providerRaw === "GOOGLE"
        ? "GOOGLE"
        : providerRaw === "FACEBOOK"
        ? "FACEBOOK"
        : "EMAIL";
    const authProvider: CustomerAuthProvider = verifiedChannel;

    const existingUser = await prisma.user.findUnique({
      where: { email: supaUser.email },
      select: { password: true, phone: true },
    });

    const passwordHash =
      pendingPassword.length >= 6
        ? await bcrypt.hash(pendingPassword, 10)
        : existingUser?.password || (await bcrypt.hash(`oauth_${Date.now()}`, 10));

    const phoneE164 =
      pendingPhone?.e164 ||
      normalizeBolivianPhone(existingUser?.phone)?.e164 ||
      null;

    const account = await ensureVerifiedCustomerAccount({
      name: pendingName || supaUser.name || "Cliente TropiGO",
      phoneE164,
      email: supaUser.email,
      passwordHash,
      authProvider,
      verified: true,
      verifiedChannel,
    });

    return await issueCustomerSessionResponse(req, account);
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo completar la verificación por enlace" },
      { status: 500 }
    );
  }
}
