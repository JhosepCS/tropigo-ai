import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { runDispatchTick } from "@/lib/orders/dispatch";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST/GET /api/cron/tick
 *
 * Motor del despacho automático. Lo llama Supabase pg_cron cada minuto (o
 * cualquier scheduler) con el header `Authorization: Bearer <secreto>`.
 *
 * Autorización: `CRON_SECRET` si está configurado, o un token derivado de
 * `ENCRYPTION_KEY` con HMAC-SHA256 y contexto propio. La derivación permite
 * programar pg_cron sin crear otra variable en Vercel y sin reutilizar la
 * clave maestra como si fuera un token.
 *
 * Prueba manual:
 *   curl -X POST https://tropigo-ai.vercel.app/api/cron/tick \
 *     -H "Authorization: Bearer $CRON_SECRET"
 */
const CRON_TOKEN_CONTEXT = "tropigo:cron-tick:v1";

function deriveCronToken(masterKey: string): string {
  return createHmac("sha256", masterKey)
    .update(CRON_TOKEN_CONTEXT)
    .digest("hex");
}

function sameSecret(provided: string, expected: string): boolean {
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

function acceptedSecrets(): string[] {
  const secrets = new Set<string>();
  const explicit = process.env.CRON_SECRET?.trim();
  if (explicit) secrets.add(explicit);
  const master = process.env.ENCRYPTION_KEY?.trim();
  if (master) secrets.add(deriveCronToken(master));
  return [...secrets];
}

function isAuthorized(req: NextRequest): boolean {
  const expected = acceptedSecrets();

  // En producción el secreto es obligatorio: sin él, cualquiera podría
  // disparar el despacho. En local se permite para facilitar las pruebas.
  if (expected.length === 0) return process.env.NODE_ENV !== "production";

  const authorization = req.headers.get("authorization") || "";
  const bearer = authorization.toLowerCase().startsWith("bearer ")
    ? authorization.slice(7).trim()
    : "";
  const headerSecret = req.headers.get("x-cron-secret")?.trim() || "";
  const provided = [bearer, headerSecret].filter(Boolean);

  return provided.some((value) =>
    expected.some((secret) => sameSecret(value, secret))
  );
}

async function handle(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json(
      { error: "No autorizado. Configura CRON_SECRET." },
      { status: 401 }
    );
  }

  try {
    const result = await runDispatchTick();
    return NextResponse.json(
      { ok: true, at: new Date().toISOString(), ...result },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("[DispatchTick] Error:", error);
    const message =
      error instanceof Error ? error.message : "Error en el tick de despacho.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return handle(req);
}

export async function POST(req: NextRequest) {
  return handle(req);
}
