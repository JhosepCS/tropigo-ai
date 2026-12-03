import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { getLoyaltyCardByCode } from "@/lib/loyalty/service";
import { getAppUrl } from "@/lib/app-url";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/loyalty-qr/[code]
 * Devuelve el QR personal de fidelidad como PNG público. Lo usa WhatsApp
 * (Meta Cloud API) para enviar la foto; el worker puede generarlo localmente.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const card = await getLoyaltyCardByCode(code);
    if (!card) {
      return NextResponse.json(
        { error: "Tarjeta de fidelidad no encontrada." },
        { status: 404 }
      );
    }

    // El QR abre la tarjeta digital en el navegador (no solo el código).
    const qrUrl = `${getAppUrl()}/fidelidad/${encodeURIComponent(card.code)}`;
    const buffer = await QRCode.toBuffer(qrUrl, {
      width: 900,
      margin: 3,
      errorCorrectionLevel: "H",
      color: { dark: "#0F172A", light: "#FFFFFF" },
    });
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=300, s-maxage=300",
        "Content-Length": String(buffer.length),
      },
    });
  } catch (error) {
    console.error("[LoyaltyQR] Error:", error);
    return NextResponse.json(
      { error: "No se pudo generar el QR de fidelidad." },
      { status: 500 }
    );
  }
}
