import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { apiGuardRole } from "@/lib/auth/guard";
import type { Role } from "@/lib/auth/rbac";
import { riderActorFromSession } from "@/lib/map/access";
import {
  mapPlaceErrorResponse,
  mapPlaceWriteLimit,
  readJsonBody,
} from "@/lib/map/http";
import { createMapPlace, listMapPlaces } from "@/lib/map/place-service";

export const dynamic = "force-dynamic";

const ALLOWED_ROLES: Role[] = [
  "RIDER",
  "MOTOTAXISTA",
  "ADMIN",
  "SUPERADMIN",
];

/**
 * GET /api/repartidor/places
 * Directorio del mapa para el repartidor con sesión iniciada.
 */
export async function GET() {
  try {
    const denied = await apiGuardRole(ALLOWED_ROLES);
    if (denied) return denied;
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
    }
    const access = await riderActorFromSession(session);
    const places = await listMapPlaces(access.actor, {
      includeInactive: access.actor.isStaff,
    });
    return NextResponse.json({ success: true, places });
  } catch (error) {
    return mapPlaceErrorResponse(error);
  }
}

/**
 * POST /api/repartidor/places
 * Alta de un negocio o punto de referencia desde el panel con sesión.
 */
export async function POST(req: NextRequest) {
  try {
    const denied = await apiGuardRole(ALLOWED_ROLES);
    if (denied) return denied;
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
    }
    const access = await riderActorFromSession(session);
    if (!access.canWrite) {
      return NextResponse.json(
        { error: "Tu perfil de repartidor no está activo." },
        { status: 403 }
      );
    }

    const limited = mapPlaceWriteLimit(
      req,
      "rider-session-map-create",
      session.userId,
      20
    );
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
