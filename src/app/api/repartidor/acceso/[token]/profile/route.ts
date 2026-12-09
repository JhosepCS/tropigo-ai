import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeAccountPhone } from "@/lib/accounts/verification";

export const dynamic = "force-dynamic";

const VEHICLE_TYPES = ["MOTO", "TORITO_TRIMOVIL", "BICICLETA"];

/**
 * GET /api/repartidor/acceso/[token]/profile
 * Datos, documentos y estado de verificación del repartidor.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const rider = await prisma.rider.findUnique({
      where: { accessToken: token },
      select: {
        id: true,
        name: true,
        phone: true,
        vehicleType: true,
        plateNumber: true,
        vehicleModel: true,
        vehicleColor: true,
        ciNumber: true,
        licenseNumber: true,
        status: true,
        phoneVerifiedAt: true,
        isActive: true,
        isAvailable: true,
        rating: true,
        totalDeliveries: true,
        totalRides: true,
      },
    });

    if (!rider) {
      return NextResponse.json({ error: "Enlace no válido." }, { status: 404 });
    }

    return NextResponse.json({ success: true, rider });
  } catch (error: any) {
    console.error("[RiderProfile GET] Error:", error);
    return NextResponse.json({ error: "No se pudo cargar el perfil." }, { status: 500 });
  }
}

/**
 * PATCH /api/repartidor/acceso/[token]/profile
 * El repartidor completa sus datos y documentos. Cambiar el WhatsApp
 * reinicia la verificación del número.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const rider = await prisma.rider.findUnique({
      where: { accessToken: token },
      select: { id: true, phone: true, status: true },
    });
    if (!rider) {
      return NextResponse.json({ error: "Enlace no válido." }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const updateData: Record<string, unknown> = {};

    if (typeof body?.name === "string" && body.name.trim().length >= 3) {
      updateData.name = body.name.trim().slice(0, 80);
    }
    if (typeof body?.vehicleType === "string") {
      const vehicleType = body.vehicleType.toUpperCase();
      if (VEHICLE_TYPES.includes(vehicleType)) updateData.vehicleType = vehicleType;
    }

    const setText = (key: string, value: unknown, max = 60) => {
      if (value === undefined) return;
      const clean = String(value || "").trim().slice(0, max);
      updateData[key] = clean || null;
    };

    if (typeof body?.plateNumber === "string" && body.plateNumber.trim()) {
      updateData.plateNumber = body.plateNumber.trim().toUpperCase().slice(0, 20);
    }
    setText("vehicleModel", body?.vehicleModel);
    setText("vehicleColor", body?.vehicleColor, 40);
    setText("ciNumber", body?.ciNumber, 20);
    setText("licenseNumber", body?.licenseNumber, 30);

    let phoneChanged = false;
    if (typeof body?.phone === "string" && body.phone.trim()) {
      const phone = normalizeAccountPhone(body.phone);
      if (!phone) {
        return NextResponse.json({ error: "WhatsApp inválido." }, { status: 400 });
      }
      if (phone !== rider.phone) {
        phoneChanged = true;
        const duplicate = await prisma.rider.findUnique({
          where: { phone },
          select: { id: true },
        });
        if (duplicate && duplicate.id !== rider.id) {
          return NextResponse.json(
            { error: "Ese WhatsApp ya pertenece a otro repartidor." },
            { status: 409 }
          );
        }
        updateData.phone = phone;
        updateData.phoneVerifiedAt = null;
      }
    }

    const updated = await prisma.rider.update({
      where: { id: rider.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        phone: true,
        vehicleType: true,
        plateNumber: true,
        vehicleModel: true,
        vehicleColor: true,
        ciNumber: true,
        licenseNumber: true,
        status: true,
        phoneVerifiedAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      rider: updated,
      requiresPhoneVerification: phoneChanged,
      message: phoneChanged
        ? "Datos guardados. Verifica tu nuevo WhatsApp con el código que enviamos."
        : "Datos del repartidor actualizados.",
    });
  } catch (error: any) {
    console.error("[RiderProfile PATCH] Error:", error);
    return NextResponse.json(
      { error: "No se pudieron guardar tus datos." },
      { status: 500 }
    );
  }
}
