import { NextResponse } from "next/server";
import {
  assertMerchantOwnership,
  ForbiddenError,
  Permission,
  requireAuth,
  requirePermission,
  requireRole,
  Role,
  UnauthorizedError,
} from "./rbac";

async function runGuard(fn: () => Promise<unknown>): Promise<NextResponse | null> {
  try {
    await fn();
    return null;
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    throw error;
  }
}

/** Exige sesión válida. Devuelve una respuesta 401/403 o null si autoriza. */
export function apiGuardAuth(): Promise<NextResponse | null> {
  return runGuard(() => requireAuth());
}

export function apiGuardRole(roles: Role[]): Promise<NextResponse | null> {
  return runGuard(() => requireRole(roles));
}

export function apiGuardPermission(
  permission: Permission
): Promise<NextResponse | null> {
  return runGuard(() => requirePermission(permission));
}

/** Exige sesión + dueño del comercio (o admin/superadmin). */
export function apiGuardMerchantOwnership(
  merchantId: string
): Promise<NextResponse | null> {
  return runGuard(async () => {
    const session = await requireAuth();
    await assertMerchantOwnership(session.userId, merchantId);
  });
}

export const ADMIN_ROLES: Role[] = ["SUPERADMIN", "ADMIN"];
export const OPS_ROLES: Role[] = ["SUPERADMIN", "ADMIN", "OPERATOR"];
