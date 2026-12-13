import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth/session";
import {
  formatCustomerAuthUser,
  getAuthChannelsStatus,
  parseVerificationMeta,
} from "@/lib/auth/customer-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [session, channels] = await Promise.all([
      getSession(),
      getAuthChannelsStatus(),
    ]);

    if (!session?.userId) {
      return NextResponse.json({
        authenticated: false,
        channels,
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      include: {
        profile: true,
        customerProfile: true,
      },
    });

    if (!user || user.status !== "ACTIVE") {
      return NextResponse.json({
        authenticated: false,
        channels,
      });
    }

    const verification = parseVerificationMeta(user.profile?.internalNotes);

    return NextResponse.json({
      authenticated: true,
      user: formatCustomerAuthUser({
        user,
        customer: user.customerProfile,
        verification,
      }),
      channels,
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        authenticated: false,
        error: error?.message || "No se pudo verificar la sesión actual",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const address =
      typeof body.defaultAddress === "string"
        ? body.defaultAddress.trim().slice(0, 220)
        : undefined;
    const reference =
      typeof body.referencePoint === "string"
        ? body.referencePoint.trim().slice(0, 220)
        : undefined;
    const lat = Number.isFinite(Number(body.savedLatitude))
      ? Number(body.savedLatitude)
      : undefined;
    const lng = Number.isFinite(Number(body.savedLongitude))
      ? Number(body.savedLongitude)
      : undefined;

    const customer = await prisma.customer.findUnique({
      where: { userId: session.userId },
    });

    if (!customer) {
      return NextResponse.json({ success: true, updated: false });
    }

    await prisma.customer.update({
      where: { id: customer.id },
      data: {
        ...(address ? { defaultAddress: address, lastLocationLabel: address } : {}),
        ...(reference !== undefined ? { referencePoint: reference } : {}),
        ...(lat !== undefined && lng !== undefined
          ? { savedLatitude: lat, savedLongitude: lng }
          : {}),
      },
    });

    return NextResponse.json({ success: true, updated: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Error al guardar ubicación" },
      { status: 500 }
    );
  }
}
