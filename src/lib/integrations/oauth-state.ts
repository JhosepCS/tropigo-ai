import crypto from "crypto";
import { getSessionSecretString } from "@/lib/auth/secret";

const ALLOWED_GOOGLE_PROVIDERS = ["google_calendar", "gmail", "google_sheets"];

function sign(payload: string): string {
  return crypto
    .createHmac("sha256", getSessionSecretString())
    .update(`tropigo:google-oauth:${payload}`)
    .digest("hex");
}

/** Firma un `state` de OAuth para evitar CSRF en el callback de Google. */
export function signGoogleOAuthState(provider: string): string {
  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = `${provider}.${nonce}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyGoogleOAuthState(
  state: string | null
): { provider: string } | null {
  if (!state) return null;
  const parts = state.split(".");
  if (parts.length !== 3) return null;
  const [provider, nonce, provided] = parts;
  if (!ALLOWED_GOOGLE_PROVIDERS.includes(provider)) return null;

  const expected = sign(`${provider}.${nonce}`);
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return { provider };
}
