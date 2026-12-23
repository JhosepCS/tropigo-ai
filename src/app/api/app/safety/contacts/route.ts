import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSession } from "@/lib/auth/session";
import {
  addTrustedContact,
  listTrustedContacts,
  MAX_TRUSTED_CONTACTS,
  removeTrustedContact,
} from "@/lib/safety/contacts";

export const dynamic = "force-dynamic";

async function requireCustomer() {
  const session = await getSession();
  if (!session?.userId) {
    return {
      error: NextResponse.json(
        { error: "Inicia sesión para gestionar tus contactos de confianza." },
        { status: 401 }
      ),
    };
  }
  if (session.role !== "CUSTOMER" || !session.customerId) {
    return {
      error: NextResponse.json(
        { error: "Esta función es solo para cuentas de cliente." },
        { status: 403 }
      ),
    };
  }
  return { customerId: session.customerId };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireCustomer();
    if ("error" in auth) return auth.error;

    const limit = checkRateLimit({
      scope: "app-safety-contacts-read",
      req,
      identifier: auth.customerId,
      limit: 60,
      windowMs: 60 * 1000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Demasiadas consultas. Espera un momento." },
        { status: 429 }
      );
    }

    const contacts = await listTrustedContacts(auth.customerId);
    return NextResponse.json(
      {
        success: true,
        contacts,
        maxContacts: MAX_TRUSTED_CONTACTS,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[AppSafetyContacts GET] Error:", error);
    return NextResponse.json(
      { error: "No se pudieron cargar tus contactos." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireCustomer();
    if ("error" in auth) return auth.error;

    const limit = checkRateLimit({
      scope: "app-safety-contacts-write",
      req,
      identifier: auth.customerId,
      limit: 15,
      windowMs: 10 * 60 * 1000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Demasiados cambios seguidos. Espera unos minutos." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const body = await req.json().catch(() => ({}));
    const result = await addTrustedContact(auth.customerId, {
      name: String(body?.name ?? ""),
      phone: String(body?.phone ?? ""),
    });
    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status }
      );
    }

    const contacts = await listTrustedContacts(auth.customerId);
    return NextResponse.json(
      {
        success: true,
        contact: result.data,
        contacts,
        maxContacts: MAX_TRUSTED_CONTACTS,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[AppSafetyContacts POST] Error:", error);
    return NextResponse.json(
      { error: "No se pudo guardar el contacto." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireCustomer();
    if ("error" in auth) return auth.error;

    const body = await req.json().catch(() => ({}));
    const contactId = String(
      req.nextUrl.searchParams.get("id") || body?.id || ""
    ).trim();
    if (!contactId) {
      return NextResponse.json(
        { error: "Falta el contacto a eliminar." },
        { status: 400 }
      );
    }

    const result = await removeTrustedContact(auth.customerId, contactId);
    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status }
      );
    }

    const contacts = await listTrustedContacts(auth.customerId);
    return NextResponse.json({
      success: true,
      contacts,
      maxContacts: MAX_TRUSTED_CONTACTS,
    });
  } catch (error) {
    console.error("[AppSafetyContacts DELETE] Error:", error);
    return NextResponse.json(
      { error: "No se pudo eliminar el contacto." },
      { status: 500 }
    );
  }
}
