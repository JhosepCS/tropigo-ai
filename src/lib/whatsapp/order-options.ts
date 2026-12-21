export interface PendingOption {
  id: string;
  titulo: string;
  mensaje: string;
}

/**
 * Normaliza la respuesta del cliente para comparar títulos, mensajes e ids
 * aunque escriba con emojis, acentos, mayúsculas o "opción 1".
 */
export function normalizeOptionIntentText(text: string): string {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/([0-9])\ufe0f?\u20e3/g, "$1")
    .replace(/[^a-z0-9#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Empareja la respuesta del cliente con una opción pendiente:
 *  - id de botón (`opt_0`, `option_1`),
 *  - número (`1`, `2`, `3` o "opción 2"),
 *  - título visible del botón,
 *  - o el mensaje canónico escrito a mano.
 */
export function matchPendingOption(
  options: PendingOption[],
  inputText: string
): PendingOption | null {
  if (!Array.isArray(options) || options.length === 0) return null;
  const raw = String(inputText || "").trim();
  if (!raw) return null;

  const idMatch = raw.toLowerCase().match(/^(?:opt|option)[_\s-]?(\d+)$/);
  if (idMatch) {
    const byId = options[Number(idMatch[1])];
    if (byId) return byId;
  }

  const normalized = normalizeOptionIntentText(raw)
    .replace(/^(opcion|el|la|numero|nro)\s+/, "")
    .trim();
  if (!normalized) return null;

  if (/^[1-3]$/.test(normalized)) {
    const byNumber = options[Number(normalized) - 1];
    if (byNumber) return byNumber;
  }

  return (
    options.find(
      (option) =>
        normalizeOptionIntentText(option.titulo) === normalized ||
        normalizeOptionIntentText(option.mensaje) === normalized
    ) || null
  );
}
