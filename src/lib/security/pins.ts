import crypto from "node:crypto";

/** PIN numérico de 4 dígitos para entrega o abordaje. */
export function generateFourDigitPin(): string {
  return String(crypto.randomInt(1000, 10000));
}

/** Token aleatorio para enlaces públicos de solo lectura o de regalo. */
export function generateOpaqueToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

/** Limpia la entrada del usuario y deja solo hasta 4 dígitos. */
export function normalizePin(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "").slice(0, 4);
}

/** Compara dos cadenas en tiempo constante (evita filtrar por temporización). */
export function safeStringEqual(left: string, right: string): boolean {
  if (!left || !right) return false;
  const a = crypto.createHash("sha256").update(left).digest();
  const b = crypto.createHash("sha256").update(right).digest();
  return crypto.timingSafeEqual(a, b);
}

/** Valida un PIN de 4 dígitos contra el guardado. */
export function verifyPin(provided: unknown, expected: string | null): boolean {
  if (!expected) return true;
  const pin = normalizePin(provided);
  if (!/^\d{4}$/.test(pin)) return false;
  return safeStringEqual(pin, expected);
}
