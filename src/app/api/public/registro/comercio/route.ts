import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeAccountPhone } from "@/lib/accounts/verification";
import { checkRateLimit } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";

const CATEGORIES = [
  "Restaurante",
  "Farmacia",
  "Súper",
  "Bebidas",
  "Café & Postres",
  "Tienda",
  "Mascotas",
  "Helados",
  "Pollería",
  "Pizzería",
  "Mercado",
];

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

async function uniqueSlug(base: string): Promise<string> {
  const root = base || "comercio";
  for (let i = 0; i < 30; i += 1) {
    const candidate = i === 0 ? root : `${root}-${i + 1}`;
    const exists = await prisma.merchant.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
}

/**
 * POST /api/public/registro/comercio
 * Registro público de comercios. Queda en verificación pendiente y sin
 * enlace de acceso hasta que el equipo TropiGO valide los datos.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));

    if (typeof body?.website === "string" && body.website.trim()) {
      return NextResponse.json({ success: true, pending: true });
    }

    const registerLimit = checkRateLimit({
      scope: "registro-comercio-ip",
      req,
      limit: 6,
      windowMs: 10 * 60 * 1000,
    });
    if (!registerLimit.allowed) {
      return NextResponse.json(
        { error: "Demasiadas solicitudes. Espera unos minutos antes de intentar de nuevo." },
        { status: 429, headers: { "Retry-After": String(registerLimit.retryAfterSeconds) } }
      );
    }

    const name = String(body?.name || "").trim().replace(/\s+/g, " ");
    if (name.length < 3 || name.length > 80) {
      return NextResponse.json(
        { error: "Escribe el nombre del comercio (mínimo 3 caracteres)." },
        { status: 400 }
      );
    }

    const ownerName = String(body?.ownerName || "").trim().replace(/\s+/g, " ");
    if (ownerName.length < 3) {
      return NextResponse.json(
        { error: "Escribe el nombre del responsable del comercio." },
        { status: 400 }
      );
    }

    const phone = normalizeAccountPhone(String(body?.phone || ""));
    if (!phone) {
      return NextResponse.json(
        { error: "Escribe un WhatsApp válido (ej: 71234567)." },
        { status: 400 }
      );
    }

    const category = String(body?.category || "Restaurante").trim();
    if (!CATEGORIES.includes(category)) {
      return NextResponse.json(
        { error: "Elige una categoría válida." },
        { status: 400 }
      );
    }

    const existing = await prisma.merchant.findFirst({
      where: { phone, name: { equals: name, mode: "insensitive" } },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        {
          error:
            "Ya recibimos una solicitud con ese nombre y WhatsApp. Te avisaremos cuando esté aprobada.",
          alreadyRegistered: true,
        },
        { status: 409 }
      );
    }

    const slug = await uniqueSlug(slugify(name));
    const nit = String(body?.nit || "").trim().slice(0, 30) || null;
    const ownerCi = String(body?.ownerCi || "").trim().slice(0, 20) || null;
    const address = String(body?.address || "").trim().slice(0, 160) || null;
    const description = String(body?.description || "").trim().slice(0, 400) || null;

    const city = await prisma.city.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });

    const merchant = await prisma.merchant.create({
      data: {
        name,
        slug,
        phone,
        ownerName,
        ownerCi,
        legalName: ownerName,
        nit,
        address,
        description,
        category,
        cityId: city?.id || null,
        verificationStatus: "PENDIENTE",
        isOpen: false,
        accessToken: null,
      },
      select: {
        id: true,
        name: true,
        category: true,
        phone: true,
        verificationStatus: true,
        createdAt: true,
      },
    });

    await prisma.activityLog
      .create({
        data: {
          action: "MERCHANT_REGISTRATION_REQUEST",
          entityName: "Merchant",
          entityId: merchant.id,
          provider: "web",
          channel: "web",
          status: "success",
          detailsJson: JSON.stringify({
            name: merchant.name,
            phone: merchant.phone,
            category: merchant.category,
            ownerName,
          }),
        },
      })
      .catch(() => {});

    return NextResponse.json({
      success: true,
      pending: true,
      merchant: {
        id: merchant.id,
        name: merchant.name,
        category: merchant.category,
        status: merchant.verificationStatus,
      },
      message:
        "Recibimos los datos de tu comercio. TropiGO revisará la información y te enviará tu enlace de acceso por WhatsApp cuando esté aprobado.",
    });
  } catch (error: any) {
    console.error("[Registro Comercio] Error:", error);
    return NextResponse.json(
      { error: "No se pudo enviar el registro. Intenta de nuevo en unos minutos." },
      { status: 500 }
    );
  }
}
