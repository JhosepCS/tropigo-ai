import { NextRequest, NextResponse } from "next/server";
import { destroySession, getSession } from "@/lib/auth/session";

export async function POST() {
  await destroySession();
  return NextResponse.json({ success: true, message: "Sesión cerrada correctamente" });
}

export async function GET(req: NextRequest) {
  let destination = "/login";
  try {
    const session = await getSession();
    if (session?.role && session.role !== "CUSTOMER") {
      destination = "/crm/login";
    }
  } catch {
    // Si la sesión no se puede leer, se usa el acceso de clientes por defecto.
  }

  await destroySession();
  const loginUrl = new URL(destination, req.url);
  loginUrl.searchParams.set("notice", "logged_out");
  return NextResponse.redirect(loginUrl);
}
