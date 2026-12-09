import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeAccountPhone } from "@/lib/accounts/verification";

export const dynamic = "force-dynamic";

/**
 * GET /api/comercio/acceso/[token]/profile
 * Datos y estado de verificación del comercio para su panel.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const merchant = await prisma.merchant.findUnique({
      where: { accessToken: token },
      select: {
        id: true,
        name: true,
        category: true,
        legalName: true,
        nit: true,
        ownerName: true,
        ownerCi: true,
        phone: true,
        address: true,
        description: true,
        verificationStatus: true,
        phoneVerifiedAt: true,
        verifiedAt: true,
        isOpen: true,
      },
    });

    if (!merchant) {
      return NextResponse.json({ error: "Enlace no válido." }, { status: 404 });
    }

    return NextResponse.json({ success: true, merchant });
  } catch (error: any) {
    console.error("[MerchantProfile GET] Error:", error);
    return NextResponse.json({ error: "No se pudo cargar el perfil." }, { status: 500 });
  }
}

/**
 * PATCH /api/comercio/acceso/[token]/profile
 * El comercio actualiza sus datos. Cambiar el WhatsApp obliga a verificar
 * el número nuevo antes de volver a quedar como verificado.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const merchant = await prisma.merchant.findUnique({
      where: { accessToken: token },
      select: { id: true, phone: true },
    });
    if (!merchant) {
      return NextResponse.json({ error: "Enlace no válido." }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const updateData: Record<string, unknown> = {};

    const setText = (key: string, value: unknown, max = 160) => {
      if (value === undefined) return;
      const clean = String(value || "").trim().slice(0, max);
      updateData[key] = clean || null;
    };

    setText("ownerName", body?.ownerName, 80);
    setText("ownerCi", body?.ownerCi, 20);
    setText("legalName", body?.legalName, 120);
    setText("nit", body?.nit, 30);
    setText("address", body?.address);
    setText("description", body?.description, 400);

    if (typeof body?.name === "string") {
      const name = body.name.trim().slice(0, 80);
      if (name.length >= 3) updateData.name = name;
    }

    let phoneChanged = false;
    if (typeof body?.phone === "string" && body.phone.trim()) {
      const phone = normalizeAccountPhone(body.phone);
      if (!phone) {
        return NextResponse.json({ error: "WhatsApp inválido." }, { status: 400 });
      }
      if (phone !== merchant.phone) {
        phoneChanged = true;
        updateData.phone = phone;
        updateData.phoneVerifiedAt = null;
        updateData.verificationStatus = "PENDIENTE";
        updateData.verifiedAt = null;
      }
    }

    const updated = await prisma.merchant.update({
      where: { id: merchant.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        category: true,
        legalName: true,
        nit: true,
        ownerName: true,
        ownerCi: true,
        phone: true,
        address: true,
        description: true,
        verificationStatus: true,
        phoneVerifiedAt: true,
        verifiedAt: true,
        isOpen: true,
      },
    });

    return NextResponse.json({
      success: true,
      merchant: updated,
      requiresPhoneVerification: phoneChanged,
      message: phoneChanged
        ? "Datos guardados. Verifica tu nuevo WhatsApp con el código que enviamos."
        : "Datos del comercio actualizados.",
    });
  } catch (error: any) {
    console.error("[MerchantProfile PATCH] Error:", error);
    return NextResponse.json(
      { error: "No se pudieron guardar los datos del comercio." },
      { status: 500 }
    );
  }
}
