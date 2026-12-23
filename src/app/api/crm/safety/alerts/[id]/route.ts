import { NextRequest, NextResponse } from "next/server";
import {
  ForbiddenError,
  requireRole,
  UnauthorizedError,
} from "@/lib/auth/rbac";
import { updateSafetyAlertStatus } from "@/lib/safety/alerts";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/crm/safety/alerts/[id]
 * El equipo de operaciones marca una alerta como EN_ATENCION o RESUELTA.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["SUPERADMIN", "ADMIN", "OPERATOR"]);
    const { id } = await params;
    const body = await req.json().catch(() => ({}));

    const result = await updateSafetyAlertStatus({
      alertId: id,
      status: body?.status,
      note: body?.note,
      userId: session.userId,
    });
    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status }
      );
    }
    return NextResponse.json({
      success: true,
      alert: result.alert,
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[CrmSafetyAlert PATCH] Error:", error);
    return NextResponse.json(
      { error: "No se pudo actualizar la alerta." },
      { status: 500 }
    );
  }
}
