import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { deleteCustomerAccount } from "@/lib/accounts/delete-account";

export const dynamic = "force-dynamic";

function clearSessionCookies(response: NextResponse, req: NextRequest) {
  const proto = req.headers.get("x-forwarded-proto") || "";
  const isHttps = proto === "https" || req.url.startsWith("https://");
  for (const name of ["tropigo_session", "atiende_session", "tropigo_logged_in"]) {
    response.cookies.set(name, "", {
      httpOnly: name !== "tropigo_logged_in",
      secure: isHttps,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }
}

/**
 * DELETE /api/public/account
 * Baja de cuenta del cliente autenticado. Requiere confirmación explícita
 * (confirm: "ELIMINAR") y bloquea la baja si hay pedidos o carreras activos.
 */
export async function DELETE(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        { error: "Inicia sesión para eliminar tu cuenta." },
        { status: 401 }
      );
    }

    if (session.role !== "CUSTOMER") {
      return NextResponse.json(
        { error: "Esta opción solo está disponible para cuentas de cliente." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const confirm = String(body?.confirm || "");

    const result = await deleteCustomerAccount({
      userId: session.userId,
      confirm,
    });

    if (!result.ok) {
      const status =
        result.code === "ACCOUNT_NOT_FOUND"
          ? 404
          : result.code === "NOT_CUSTOMER"
          ? 403
          : result.code === "ACTIVE_ORDERS"
          ? 409
          : 400;
      return NextResponse.json(
        { error: result.error, code: result.code },
        { status }
      );
    }

    const response = NextResponse.json({
      success: true,
      message: "Tu cuenta y tus datos personales fueron eliminados.",
    });
    clearSessionCookies(response, req);
    return response;
  } catch (error) {
    console.error("[Account DELETE] Error:", error);
    return NextResponse.json(
      { error: "No se pudo eliminar la cuenta. Inténtalo nuevamente." },
      { status: 500 }
    );
  }
}
