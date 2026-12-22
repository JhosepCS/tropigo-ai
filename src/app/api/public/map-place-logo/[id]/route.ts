import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const LOGO_DATA_URL_PATTERN =
  /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

/**
 * GET /api/public/map-place-logo/[id]
 * Sirve el logo guardado como data URL con caché inmutable (la URL incluye
 * ?v=<updatedAt>, así que un cambio de logo genera una URL nueva).
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const place = await prisma.mapPlace.findUnique({
      where: { id },
      select: { logoUrl: true },
    });
    const match = place?.logoUrl?.match(LOGO_DATA_URL_PATTERN);
    if (!match) {
      return NextResponse.json(
        { error: "Logo no encontrado." },
        { status: 404 }
      );
    }

    const mime = match[1];
    const bytes = Buffer.from(match[2], "base64");
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Length": String(bytes.length),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[MapPlaceLogo GET] Error:", error);
    return NextResponse.json(
      { error: "No se pudo cargar el logo." },
      { status: 500 }
    );
  }
}
