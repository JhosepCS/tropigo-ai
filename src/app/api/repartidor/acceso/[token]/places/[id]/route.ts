import { NextRequest, NextResponse } from "next/server";
import { tokenRiderActor } from "@/lib/map/access";
import {
  mapPlaceErrorResponse,
  mapPlaceWriteLimit,
  readJsonBody,
} from "@/lib/map/http";
import { updateMapPlace } from "@/lib/map/place-service";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/repartidor/acceso/[token]/places/[id]
 * El repartidor solo puede corregir los lugares que él mismo registró.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ token: string; id: string }> }
) {
  try {
    const { token, id } = await params;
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

    const limited = mapPlaceWriteLimit(req, "rider-token-map-update", token, 40);
    if (limited) return limited;

    const body = await readJsonBody(req);
    if (body == null) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }
    const place = await updateMapPlace(id, body, access.actor);
    return NextResponse.json({ success: true, place });
  } catch (error) {
    return mapPlaceErrorResponse(error);
  }
}
