import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth/session";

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
 * El perfil solo se lee o modifica con la sesión autenticada del cliente.
 * Nunca se confía en un teléfono enviado por el navegador: eso permitía
 * enumerar direcciones y códigos de fidelidad de terceros.
 */
async function resolveSessionCustomer() {
  const session = await getSession();
  if (!session?.userId || session.role !== "CUSTOMER") return null;

  if (session.customerId) {
    const byId = await prisma.customer.findUnique({
      where: { id: session.customerId },
    });
    if (byId) return byId;
  }

  return prisma.customer.findFirst({
    where: { userId: session.userId },
  });
}

/**
 * GET /api/public/account/profile
 * Datos del cliente autenticado para la app (perfil, verificación y fidelidad).
 */
export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        { error: "Inicia sesión para ver tu perfil." },
        { status: 401 }
      );
    }

    const customer = await resolveSessionCustomer();
    if (!customer) {
      return NextResponse.json({ exists: false, verified: false });
    }

    return NextResponse.json({
      exists: true,
      customer: toPublicCustomer(customer),
    });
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
 * Guarda nombre, dirección, referencia y última ubicación del cliente
 * autenticado. El teléfono sale de la sesión, no del cuerpo de la petición.
 */
export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        { error: "Inicia sesión para guardar tu perfil." },
        { status: 401 }
      );
    }

    const existing = await resolveSessionCustomer();
    if (!existing) {
      return NextResponse.json(
        { error: "No se encontró un perfil de cliente para esta cuenta." },
        { status: 404 }
      );
    }

    const body = await req.json().catch(() => ({}));

    const name =
      typeof body?.name === "string" ? body.name.trim().slice(0, 80) : undefined;
    const address =
      typeof body?.address === "string"
        ? body.address.trim().slice(0, 160)
        : undefined;
    const reference =
      typeof body?.reference === "string"
        ? body.reference.trim().slice(0, 160)
        : undefined;
    const latitude =
      typeof body?.latitude === "number" && Number.isFinite(body.latitude)
        ? body.latitude
        : undefined;
    const longitude =
      typeof body?.longitude === "number" && Number.isFinite(body.longitude)
        ? body.longitude
        : undefined;

    const updated = await prisma.customer.update({
      where: { id: existing.id },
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

    return NextResponse.json({
      success: true,
      customer: toPublicCustomer(updated),
    });
  } catch (error: any) {
    console.error("[AccountProfile PATCH] Error:", error);
    return NextResponse.json(
      { error: "No se pudieron guardar tus datos." },
      { status: 500 }
    );
  }
}
