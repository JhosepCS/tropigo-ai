import { NextResponse } from "next/server";
import { apiGuardRole, ADMIN_ROLES } from "@/lib/auth/guard";
import {
  getConfiguredLoyaltyPrizes,
  LoyaltyPrize,
  resetConfiguredLoyaltyPrizes,
  saveConfiguredLoyaltyPrizes,
} from "@/lib/loyalty/prizes";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const denied = await apiGuardRole(ADMIN_ROLES);
    if (denied) return denied;

    const prizes = await getConfiguredLoyaltyPrizes(true);
    return NextResponse.json({ prizes });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "No se pudieron cargar los premios." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const denied = await apiGuardRole(ADMIN_ROLES);
    if (denied) return denied;

    const body = await request.json().catch(() => ({}));

    if (body?.reset === true) {
      const prizes = await resetConfiguredLoyaltyPrizes();
      return NextResponse.json({ prizes, message: "Premios restaurados a los valores predeterminados." });
    }

    if (!Array.isArray(body?.prizes)) {
      return NextResponse.json(
        { error: "El formato de 'prizes' debe ser una lista." },
        { status: 400 }
      );
    }

    const prizes = await saveConfiguredLoyaltyPrizes(body.prizes as LoyaltyPrize[]);
    return NextResponse.json({
      prizes,
      message: "Premios de la ruleta guardados correctamente.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "No se pudieron guardar los premios." },
      { status: 400 }
    );
  }
}
