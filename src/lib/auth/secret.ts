const REQUIRED_SECRET_MESSAGE =
  "ENCRYPTION_KEY (o SESSION_SECRET) es obligatoria. Configura una clave segura en el servidor.";

/**
 * Devuelve el secreto de firma de sesiones. Falla cerrado: nunca usa un
 * valor por defecto conocido que permita falsificar tokens.
 */
export function getSessionSecretString(): string {
  const envKey =
    process.env.ENCRYPTION_KEY?.trim() || process.env.SESSION_SECRET?.trim();
  if (!envKey) {
    throw new Error(REQUIRED_SECRET_MESSAGE);
  }
  return envKey;
}

export function getSessionSecret(): Uint8Array {
  return new TextEncoder().encode(getSessionSecretString());
}
