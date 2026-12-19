import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, UnauthorizedError } from "@/lib/auth/rbac";
import { listUserSessions } from "@/lib/auth/session";
import { normalizeBolivianPhone } from "@/lib/auth/customer-auth";

export async function GET() {
  try {
    const session = await requireAuth();

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        createdAt: true,
        profile: {
          select: {
            documentNumber: true,
            avatarUrl: true,
            internalNotes: true,
          },
        },
        riderProfile: {
          select: {
            id: true,
            vehicleType: true,
            plateNumber: true,
            isAvailable: true,
            rating: true,
            totalDeliveries: true,
            totalRides: true,
          },
        },
        ownedMerchants: {
          select: {
            id: true,
            name: true,
            category: true,
            isOpen: true,
          },
        },
        customerProfile: {
          select: {
            id: true,
            totalOrders: true,
            totalRides: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
    }

    const sessions = await listUserSessions(user.id);

    return NextResponse.json({
      success: true,
      user,
      activeSessions: sessions,
    });
  } catch (error: any) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error("[Auth/me] Error al obtener perfil:", error?.message || error);
    return NextResponse.json({ error: "Error al obtener perfil" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireAuth();
    const { name, phone, documentNumber } = await req.json();

    const updateUserData: { name?: string; phone?: string } = {};
    if (typeof name === "string" && name.trim()) updateUserData.name = name.trim();
    if (typeof phone === "string" && phone.trim()) {
      const parsedPhone = normalizeBolivianPhone(phone);
      if (!parsedPhone) {
        return NextResponse.json(
          { error: "Ingresa un WhatsApp válido, por ejemplo 71234567 o +59171234567." },
          { status: 400 }
        );
      }
      updateUserData.phone = parsedPhone.e164;
    }

    const updatedUser = await prisma.user.update({
      where: { id: session.userId },
      data: {
        ...updateUserData,
        profile: documentNumber
          ? {
              upsert: {
                create: { documentNumber: String(documentNumber).trim() },
                update: { documentNumber: String(documentNumber).trim() },
              },
            }
          : undefined,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        profile: { select: { documentNumber: true } },
      },
    });

    return NextResponse.json({
      success: true,
      message: "Perfil actualizado correctamente",
      user: updatedUser,
    });
  } catch (error: any) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error("[Auth/me] Error al actualizar perfil:", error?.message || error);
    return NextResponse.json(
      { error: "No se pudo actualizar tu perfil. Intenta nuevamente." },
      { status: 500 }
    );
  }
}
