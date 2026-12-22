import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { apiGuardRole, OPS_ROLES } from "@/lib/auth/guard";
import {
  mapPlaceErrorResponse,
  mapPlaceWriteLimit,
  readJsonBody,
} from "@/lib/map/http";
import { deleteMapPlace, updateMapPlace } from "@/lib/map/place-service";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/admin/map-places/[id]
 * Edición completa y moderación (activo / verificado) para staff.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const denied = await apiGuardRole(OPS_ROLES);
    if (denied) return denied;
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
    }

    const limited = mapPlaceWriteLimit(
      req,
      "admin-map-update",
      session.userId,
      80
    );
    if (limited) return limited;

    const { id } = await params;
    const body = await readJsonBody(req);
    if (body == null) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }
    const place = await updateMapPlace(id, body, {
      userId: session.userId,
      isStaff: true,
    });
    return NextResponse.json({ success: true, place });
  } catch (error) {
    return mapPlaceErrorResponse(error);
  }
}

/**
 * DELETE /api/admin/map-places/[id]
 * Elimina un lugar del directorio (solo staff).
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const denied = await apiGuardRole(OPS_ROLES);
    if (denied) return denied;
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Sesión no válida." }, { status: 401 });
    }

    const limited = mapPlaceWriteLimit(
      req,
      "admin-map-delete",
      session.userId,
      40
    );
    if (limited) return limited;

    const { id } = await params;
    const result = await deleteMapPlace(id, {
      userId: session.userId,
      isStaff: true,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return mapPlaceErrorResponse(error);
  }
}
