import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeAccountPhone } from "@/lib/accounts/verification";

export const dynamic = "force-dynamic";

function toPublicCustomer(customer: {
  id: string;
  name: string | null;
  phone: string;
  defaultAddress: string | null;
  referencePoint: string | null;
  lastLocationLabel: string | null;
  savedLatitude: number | null;
  savedLongitude: number | null;
  phoneVerifiedAt: Date | null;
  loyaltyCode: string | null;
  loyaltyStamps: number;
  loyaltyFirstWheelClaimed: boolean;
  totalOrders: number;
  totalRides: number;
}) {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    address: customer.defaultAddress || customer.lastLocationLabel || null,
    reference: customer.referencePoint,
    latitude: customer.savedLatitude,
    longitude: customer.savedLongitude,
    verified: Boolean(customer.phoneVerifiedAt),
    phoneVerifiedAt: customer.phoneVerifiedAt?.toISOString() || null,
    loyaltyCode: customer.loyaltyCode,
    loyaltyStamps: customer.loyaltyStamps,
    loyaltyFirstWheelClaimed: customer.loyaltyFirstWheelClaimed,
    totalOrders: customer.totalOrders,
    totalRides: customer.totalRides,
  };
}

/**
 * GET /api/public/account/profile?phone=71234567
 * Datos del cliente para la app (perfil, verificación y fidelidad).
 */
export async function GET(req: NextRequest) {
  try {
    const phone = normalizeAccountPhone(
      new URL(req.url).searchParams.get("phone") || ""
    );
    if (!phone) {
      return NextResponse.json({ error: "Teléfono inválido." }, { status: 400 });
    }

    const customer = await prisma.customer.findUnique({ where: { phone } });
    if (!customer) {
      return NextResponse.json({ exists: false, verified: false });
    }

    return NextResponse.json({ exists: true, customer: toPublicCustomer(customer) });
  } catch (error: any) {
    console.error("[AccountProfile GET] Error:", error);
    return NextResponse.json(
      { error: "No se pudo cargar tu perfil." },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/public/account/profile
 * Guarda nombre, dirección, referencia y última ubicación del cliente.
 */
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const phone = normalizeAccountPhone(String(body?.phone || ""));
    if (!phone) {
      return NextResponse.json({ error: "Teléfono inválido." }, { status: 400 });
    }

    const name =
      typeof body?.name === "string" ? body.name.trim().slice(0, 80) : undefined;
    const address =
      typeof body?.address === "string" ? body.address.trim().slice(0, 160) : undefined;
    const reference =
      typeof body?.reference === "string" ? body.reference.trim().slice(0, 160) : undefined;
    const latitude =
      typeof body?.latitude === "number" && Number.isFinite(body.latitude)
        ? body.latitude
        : undefined;
    const longitude =
      typeof body?.longitude === "number" && Number.isFinite(body.longitude)
        ? body.longitude
        : undefined;

    const existing = await prisma.customer.findUnique({
      where: { phone },
      select: { id: true, loyaltyCode: true },
    });

    if (!existing) {
      const created = await prisma.customer.create({
        data: {
          phone,
          name: name || null,
          defaultAddress: address || null,
          referencePoint: reference || null,
          savedLatitude: latitude ?? null,
          savedLongitude: longitude ?? null,
          lastLocationLabel: address || null,
        },
      });
      return NextResponse.json({ success: true, customer: toPublicCustomer(created) });
    }

    const updated = await prisma.customer.update({
      where: { phone },
      data: {
        ...(name !== undefined ? { name: name || null } : {}),
        ...(address !== undefined
          ? { defaultAddress: address || null, lastLocationLabel: address || null }
          : {}),
        ...(reference !== undefined ? { referencePoint: reference || null } : {}),
        ...(latitude !== undefined ? { savedLatitude: latitude } : {}),
        ...(longitude !== undefined ? { savedLongitude: longitude } : {}),
      },
    });

    return NextResponse.json({ success: true, customer: toPublicCustomer(updated) });
  } catch (error: any) {
    console.error("[AccountProfile PATCH] Error:", error);
    return NextResponse.json(
      { error: "No se pudieron guardar tus datos." },
      { status: 500 }
    );
  }
}
