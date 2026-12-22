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
import { updateMapPlace, deleteMapPlace } from "@/lib/map/place-service";

export const dynamic = "force-dynamic";

const ALLOWED_ROLES: Role[] = [
  "RIDER",
  "MOTOTAXISTA",
  "ADMIN",
  "SUPERADMIN",
];

/**
 * PATCH /api/repartidor/places/[id]
 * Corrige un lugar propio (o cualquiera si es admin/superadmin).
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id } = await params;
    const limited = mapPlaceWriteLimit(
      req,
      "rider-session-map-update",
      session.userId,
      60
    );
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

/**
 * DELETE /api/repartidor/places/[id]
 * Solo admin/superadmin pueden eliminar lugares desde este panel.
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const denied = await apiGuardRole(ALLOWED_ROLES);
    if (denied) return denied;
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
    }
    const access = await riderActorFromSession(session);
    if (!access.actor.isStaff) {
      return NextResponse.json(
        { error: "No tienes permiso para eliminar lugares." },
        { status: 403 }
      );
    }

    const limited = mapPlaceWriteLimit(
      req,
      "rider-session-map-delete",
      session.userId,
      40
    );
    if (limited) return limited;

    const { id } = await params;
    const result = await deleteMapPlace(id, access.actor);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return mapPlaceErrorResponse(error);
  }
}
