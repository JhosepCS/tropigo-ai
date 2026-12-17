import { NextResponse } from "next/server";
import { disconnectWhatsAppSecurely } from "@/lib/whatsapp/meta-manager";
import { requireRole, UnauthorizedError, ForbiddenError } from "@/lib/auth/rbac";

export async function POST() {
  try {
    await requireRole(["SUPERADMIN", "ADMIN"]);
    await disconnectWhatsAppSecurely();
    return NextResponse.json({
      success: true,
      message: "WhatsApp Business Cloud API desconectado de forma segura.",
    });
  } catch (error: any) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("Error al desconectar WhatsApp:", error);
    return NextResponse.json(
      { error: error.message || "Error al desconectar WhatsApp" },
      { status: 500 }
    );
  }
}
