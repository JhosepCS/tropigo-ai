import { NextRequest, NextResponse } from "next/server";
import { requireRole, UnauthorizedError, ForbiddenError } from "@/lib/auth/rbac";

export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_DATA_URL_LENGTH = Math.ceil((MAX_UPLOAD_BYTES * 4) / 3) + 64;
const ALLOWED_IMAGE_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const DATA_URL_PATTERN =
  /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;

export async function POST(req: NextRequest) {
  try {
    await requireRole(["SUPERADMIN", "ADMIN", "OPERATOR"]);

    const contentLength = Number(req.headers.get("content-length") || "0");
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_UPLOAD_BYTES + 512 * 1024
    ) {
      return NextResponse.json(
        { error: "La imagen supera el límite de 4 MB." },
        { status: 413 }
      );
    }

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");

      if (!file || typeof file === "string") {
        return NextResponse.json(
          { error: "No se proporcionó ningún archivo." },
          { status: 400 }
        );
      }

      if (!ALLOWED_IMAGE_MIME.has(file.type)) {
        return NextResponse.json(
          { error: "Solo se permiten imágenes JPG, PNG, WEBP o GIF." },
          { status: 415 }
        );
      }

      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "La imagen supera el límite de 4 MB." },
          { status: 413 }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const dataUrl = `data:${file.type};base64,${buffer.toString("base64")}`;

      return NextResponse.json({
        success: true,
        url: dataUrl,
        fileName: file.name,
        size: file.size,
      });
    }

    const body = await req.json().catch(() => ({}));
    const dataUrl = typeof body?.dataUrl === "string" ? body.dataUrl.trim() : "";

    if (!dataUrl) {
      return NextResponse.json(
        { error: "Formato no soportado." },
        { status: 400 }
      );
    }

    if (dataUrl.length > MAX_DATA_URL_LENGTH || !DATA_URL_PATTERN.test(dataUrl)) {
      return NextResponse.json(
        { error: "La imagen debe ser JPG, PNG, WEBP o GIF de hasta 4 MB." },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true, url: dataUrl });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("Error en subida de archivo:", error);
    return NextResponse.json(
      { error: "No se pudo procesar el archivo." },
      { status: 500 }
    );
  }
}
