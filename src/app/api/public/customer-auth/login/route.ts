import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  issueCustomerSessionResponse,
  normalizeBolivianPhone,
  parseVerificationMeta,
} from "@/lib/auth/customer-auth";
import { ensureLoyaltyCode } from "@/lib/loyalty/service";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawIdentifier = String(body?.identifier || "").trim();
    const password = String(body?.password || "");

    if (!rawIdentifier || !password) {
      return NextResponse.json(
        { error: "Ingresa tu celular o correo y tu contraseña." },
        { status: 400 }
      );
    }

    const cleanIdentifier = rawIdentifier.toLowerCase();
    const phoneParsed = normalizeBolivianPhone(rawIdentifier);

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: cleanIdentifier },
          ...(phoneParsed
            ? [{ phone: phoneParsed.e164 }, { phone: phoneParsed.national }]
            : [{ phone: rawIdentifier }]),
        ],
      },
      include: {
        profile: true,
        customerProfile: true,
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Cuenta no encontrada. Verifica tus datos o crea una cuenta nueva." },
        { status: 401 }
      );
    }

    if (user.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Tu cuenta está inactiva o suspendida." },
        { status: 403 }
      );
    }

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      return NextResponse.json(
        { error: "Contraseña incorrecta. Inténtalo nuevamente." },
        { status: 401 }
      );
    }

    let customer = user.customerProfile;
    const verification = parseVerificationMeta(user.profile?.internalNotes);

    if (!customer && user.phone && verification.verified) {
      const normalized = normalizeBolivianPhone(user.phone);
      if (normalized) {
        const existingCustomer = await prisma.customer.findUnique({
          where: { phone: normalized.e164 },
        });
        if (existingCustomer && !existingCustomer.userId) {
          customer = await prisma.customer.update({
            where: { id: existingCustomer.id },
            data: { userId: user.id, name: user.name },
          });
        } else if (!existingCustomer) {
          customer = await prisma.customer.create({
            data: { userId: user.id, phone: normalized.e164, name: user.name },
          });
        }
      }
    }

    if (customer && !customer.loyaltyCode) {
      try {
        const code = await ensureLoyaltyCode(customer.id);
        customer = { ...customer, loyaltyCode: code };
      } catch {
        // No bloquear inicio de sesión
      }
    }

    return await issueCustomerSessionResponse(req, {
      user,
      customer,
      verification,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudo iniciar sesión" },
      { status: 500 }
    );
  }
}
