import { NextRequest, NextResponse } from "next/server";
import { getMaskedWhatsAppStatus } from "@/lib/whatsapp/meta-manager";
import { apiGuardRole, ADMIN_ROLES } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const denied = await apiGuardRole(ADMIN_ROLES);
    if (denied) return denied;

    const origin = req.headers.get("origin") || req.nextUrl.origin || undefined;
    const status = await getMaskedWhatsAppStatus(origin);
    return NextResponse.json({
      success: true,
      ...status,
    });
  } catch (error: any) {
    console.error("Error al obtener estado de WhatsApp Meta Cloud API:", error);
    return NextResponse.json(
      { error: error.message || "Error al obtener estado de WhatsApp" },
      { status: 500 }
    );
  }
}
