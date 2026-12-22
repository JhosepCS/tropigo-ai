import { NextRequest, NextResponse } from "next/server";
import { tokenRiderActor } from "@/lib/map/access";
import {
  mapPlaceErrorResponse,
  mapPlaceWriteLimit,
  readJsonBody,
} from "@/lib/map/http";
import { createMapPlace, listMapPlaces } from "@/lib/map/place-service";

export const dynamic = "force-dynamic";

/**
 * GET /api/repartidor/acceso/[token]/places
 * Directorio orientativo de Ivirgarzama para el repartidor (solo lectura).
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const access = await tokenRiderActor(token);
    if (!access) {
      return NextResponse.json({ error: "Enlace no válido." }, { status: 404 });
    }
    const places = await listMapPlaces(access.actor);
    return NextResponse.json({ success: true, places });
  } catch (error) {
    return mapPlaceErrorResponse(error);
  }
}

/**
 * POST /api/repartidor/acceso/[token]/places
 * El repartidor registra un negocio o punto de referencia que encontró.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const access = await tokenRiderActor(token);
    if (!access) {
      return NextResponse.json({ error: "Enlace no válido." }, { status: 404 });
    }
    if (!access.canWrite) {
      return NextResponse.json(
        { error: "Tu cuenta de repartidor no está activa." },
        { status: 403 }
      );
    }

    const limited = mapPlaceWriteLimit(req, "rider-token-map-create", token, 15);
    if (limited) return limited;

    const body = await readJsonBody(req);
    if (body == null) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }
    const place = await createMapPlace(body, access.actor);
    return NextResponse.json({ success: true, place }, { status: 201 });
  } catch (error) {
    return mapPlaceErrorResponse(error);
  }
}
