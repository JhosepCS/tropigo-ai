import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { renderCatalogCard } from "@/lib/catalog/card";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/catalog-card
 * Tarjeta PNG del menú actual. Se usa como miniatura en el CRM y como imagen
 * de respaldo cuando los productos todavía no tienen fotos cargadas.
 */
export async function GET() {
  try {
    const products = await prisma.product.findMany({
      where: {
        isAvailable: true,
        merchant: { isOpen: true },
      },
      include: {
        merchant: { select: { name: true } },
      },
      orderBy: [{ imageUrl: "desc" }, { order: "asc" }, { price: "asc" }],
      take: 8,
    });

    const items = products.map((product) => ({
      nombre: product.name.replace(/^\[DEMO\]\s*/i, ""),
      precio: `${product.price.toFixed(0)} Bs.`,
      comercio: product.merchant?.name?.replace(/^\[DEMO\]\s*/i, "") || "TropiGO",
    }));

    const buffer = await renderCatalogCard(items, {
      businessName: "TropiGO",
      subtitle: "Catálogo de hoy · precios en Bs.",
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=60, s-maxage=60",
        "Content-Length": String(buffer.length),
      },
    });
  } catch (error: any) {
    console.error("[CatalogCard] Error:", error);
    return NextResponse.json(
      { error: "No se pudo generar la tarjeta del menú." },
      { status: 500 }
    );
  }
}
