import { createHash } from "node:crypto";
import { getSessionSecretString } from "./secret";

/** Vigencia del enlace de recuperación enviado por WhatsApp. */
export const PASSWORD_RESET_TTL_MINUTES = 30;

/**
 * El token en claro solo viaja en el enlace; en la base se guarda su hash
 * con el secreto de sesión para que una fuga de BD no permita canjearlo.
 */
export function hashPasswordResetToken(rawToken: string): string {
  const secret = getSessionSecretString();
  return createHash("sha256")
    .update(`${String(rawToken || "").trim()}:${secret}`)
    .digest("hex");
}

/** Acepta solo rutas internas para evitar redirecciones abiertas en `from`. */
export function sanitizeInternalPath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return null;
  if (value.startsWith("/api/")) return null;
  return value;
}
