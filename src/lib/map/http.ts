import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { MapPlaceError } from "./place-service";

/** Respuesta uniforme para errores del directorio del mapa. */
export function mapPlaceErrorResponse(error: unknown): NextResponse {
  if (error instanceof MapPlaceError) {
    return NextResponse.json(
      {
        error: error.message,
        ...(error.existingId ? { existingId: error.existingId } : {}),
      },
      { status: error.status }
    );
  }
  console.error("[MapPlaces API] Error:", error);
  return NextResponse.json(
    { error: "No se pudo completar la operación. Intenta de nuevo." },
    { status: 500 }
  );
}

/** Límite por IP + identificador para escrituras del directorio. */
export function mapPlaceWriteLimit(
  req: NextRequest,
  scope: string,
  identifier: string,
  limit = 20
): NextResponse | null {
  const result = checkRateLimit({
    scope,
    req,
    identifier,
    limit,
    windowMs: 10 * 60 * 1000,
  });
  if (result.allowed) return null;
  return NextResponse.json(
    {
      error: `Demasiados cambios seguidos. Espera ${result.retryAfterSeconds} s antes de intentar de nuevo.`,
    },
    {
      status: 429,
      headers: { "Retry-After": String(result.retryAfterSeconds) },
    }
  );
}

export async function readJsonBody(req: NextRequest): Promise<unknown> {
  const MAX_BODY_CHARS = 1_000_000;
  const declared = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_CHARS) return null;
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_BODY_CHARS) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
