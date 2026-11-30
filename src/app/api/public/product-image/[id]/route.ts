import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/product-image/[id]
 * Sirve la foto de un producto como imagen pública. El CRM guarda las fotos
 * como data URL, pero WhatsApp (Meta y Baileys) necesita una URL https real.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const product = await prisma.product.findUnique({
      where: { id },
      select: {
        imageUrl: true,
        images: { select: { imageUrl: true }, take: 1 },
      },
    });

    const raw = product?.images[0]?.imageUrl || product?.imageUrl;
    if (!raw) {
      return NextResponse.json(
        { error: "El producto no tiene foto." },
        { status: 404 }
      );
    }

    if (/^https?:\/\//i.test(raw)) {
      return NextResponse.redirect(raw);
    }

    if (raw.startsWith("/")) {
      const appUrl = (process.env.APP_URL || "").replace(/\/+$/, "");
      if (appUrl) return NextResponse.redirect(`${appUrl}${raw}`);
      return NextResponse.json(
        { error: "Ruta de imagen no disponible." },
        { status: 404 }
      );
    }

    const match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
    if (!match) {
      return NextResponse.json(
        { error: "Formato de imagen no válido." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(match[2], "base64");
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": match[1],
        "Cache-Control": "public, max-age=3600, s-maxage=3600",
        "Content-Length": String(buffer.length),
      },
    });
  } catch (error) {
    console.error("[ProductImage] Error:", error);
    return NextResponse.json(
      { error: "No se pudo cargar la foto del producto." },
      { status: 500 }
    );
  }
}
