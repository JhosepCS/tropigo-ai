import { NextRequest, NextResponse } from "next/server";
import { apiGuardRole, ADMIN_ROLES } from "@/lib/auth/guard";
import { getAppUrl } from "@/lib/app-url";
import { signGoogleOAuthState } from "@/lib/integrations/oauth-state";

const SCOPES: Record<string, string> = {
  google_calendar: "https://www.googleapis.com/auth/calendar",
  gmail: "https://www.googleapis.com/auth/gmail.send",
  google_sheets:
    "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/spreadsheets",
};

export async function GET(req: NextRequest) {
  const denied = await apiGuardRole(ADMIN_ROLES);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const provider = searchParams.get("provider") || "google_calendar";
  const scope = SCOPES[provider];

  if (!scope) {
    return NextResponse.json(
      { error: "Proveedor de integración no soportado." },
      { status: 400 }
    );
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    return NextResponse.redirect(
      new URL(
        "/dashboard/integraciones?error=google_not_configured",
        req.url
      )
    );
  }

  const redirectUri = `${getAppUrl()}/api/integrations/google/callback`;
  const state = signGoogleOAuthState(provider);

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(
    clientId
  )}&redirect_uri=${encodeURIComponent(
    redirectUri
  )}&response_type=code&scope=${encodeURIComponent(
    scope
  )}&access_type=offline&prompt=consent&include_granted_scopes=true&state=${encodeURIComponent(
    state
  )}`;

  return NextResponse.redirect(authUrl);
}
