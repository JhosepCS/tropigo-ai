import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { apiGuardRole, OPS_ROLES } from "@/lib/auth/guard";
import {
  mapPlaceErrorResponse,
  mapPlaceWriteLimit,
  readJsonBody,
} from "@/lib/map/http";
import { createMapPlace, listMapPlaces } from "@/lib/map/place-service";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/map-places
 * Listado completo del directorio (incluye lugares pausados) para staff.
 */
export async function GET() {
  try {
    const denied = await apiGuardRole(OPS_ROLES);
    if (denied) return denied;
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
    }
    const places = await listMapPlaces(
      { userId: session.userId, isStaff: true },
      { includeInactive: true }
    );
    return NextResponse.json({ success: true, places });
  } catch (error) {
    return mapPlaceErrorResponse(error);
  }
}

/**
 * POST /api/admin/map-places
 * Alta de un negocio o lugar desde el CRM (queda verificado).
 */
export async function POST(req: NextRequest) {
  try {
    const denied = await apiGuardRole(OPS_ROLES);
    if (denied) return denied;
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
    }

    const limited = mapPlaceWriteLimit(
      req,
      "admin-map-create",
      session.userId,
      40
    );
    if (limited) return limited;

    const body = await readJsonBody(req);
    if (body == null) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }
    const place = await createMapPlace(body, {
      userId: session.userId,
      isStaff: true,
    });
    return NextResponse.json({ success: true, place }, { status: 201 });
  } catch (error) {
    return mapPlaceErrorResponse(error);
  }
}
