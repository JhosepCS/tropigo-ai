import { IAssistantTool } from "./types";

export interface OrderOption {
  id: string;
  titulo: string;
  mensaje: string;
}

export const MAX_OPTION_TITLE_CHARS = 20;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 3;
const MAX_OPTIONS_TEXT_CHARS = 600;
const MAX_OPTION_MESSAGE_CHARS = 400;

/** Recorta respetando pares surrogados (emojis) para no partir un carácter. */
function truncateChars(value: string, maxChars: number): string {
  const chars = Array.from(value);
  if (chars.length <= maxChars) return value;
  return chars.slice(0, maxChars).join("").trimEnd();
}

/**
 * Los botones de WhatsApp/Meta cuentan máximo 20 caracteres. Se recorta por
 * unidades UTF-16 (como lo hace el envío) sin dejar un emoji partido a la mitad.
 */
function truncateTitle(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  let cut = value.slice(0, maxChars);
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
  return cut.trimEnd();
}

function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function cleanTitle(value: unknown): string {
  const text = cleanText(value).replace(/\s+/g, " ");
  return truncateTitle(text, MAX_OPTION_TITLE_CHARS);
}

function normalizeForCompare(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Valida y normaliza los argumentos de `mostrar_opciones`.
 * Se exporta para reutilizar la misma validación en canales y pruebas.
 */
export function normalizeOrderOptions(raw: any): {
  ok: boolean;
  texto?: string;
  opciones?: OrderOption[];
  error?: string;
} {
  const texto = truncateChars(cleanText(raw?.texto ?? raw?.text ?? ""), MAX_OPTIONS_TEXT_CHARS);
  if (!texto) {
    return { ok: false, error: "El texto que acompaña a las opciones no puede estar vacío." };
  }

  const rawOptions = Array.isArray(raw?.opciones)
    ? raw.opciones
    : Array.isArray(raw?.options)
    ? raw.options
    : [];

  const seenTitles = new Set<string>();
  const seenMessages = new Set<string>();
  const opciones: OrderOption[] = [];

  for (const item of rawOptions) {
    if (opciones.length >= MAX_OPTIONS) break;
    const titulo = cleanTitle(item?.titulo ?? item?.title ?? item?.label);
    const mensaje = truncateChars(
      cleanText(item?.mensaje ?? item?.message ?? item?.value ?? item?.texto),
      MAX_OPTION_MESSAGE_CHARS
    );
    if (!titulo || !mensaje) continue;

    const titleKey = normalizeForCompare(titulo);
    const messageKey = normalizeForCompare(mensaje);
    if (!titleKey || seenTitles.has(titleKey) || seenMessages.has(messageKey)) continue;

    seenTitles.add(titleKey);
    seenMessages.add(messageKey);
    opciones.push({
      id: `opt_${opciones.length}`,
      titulo,
      mensaje,
    });
  }

  if (opciones.length < MIN_OPTIONS) {
    return {
      ok: false,
      error: "Se necesitan al menos 2 opciones válidas con título y mensaje.",
    };
  }

  return { ok: true, texto, opciones };
}

/**
 * Envía 2 o 3 botones táctiles de WhatsApp con opciones concretas.
 * El canal (worker Baileys o Meta Cloud) detecta el resultado de esta
 * herramienta y renderiza los botones; al tocar uno, el mensaje canónico
 * de la opción se procesa como si el cliente lo hubiera escrito.
 */
export const orderOptionsTool: IAssistantTool = {
  name: "mostrar_opciones",
  description:
    "Envía al cliente 2 o 3 botones táctiles de WhatsApp con opciones concretas para elegir con un solo toque. " +
    "Úsala cuando ofrezcas alternativas (productos, comercios, bebidas, zonas o métodos de pago) en lugar de escribir una lista. " +
    "En 'texto' va una pregunta breve SIN enumerar las opciones; cada opción lleva 'titulo' (máximo 20 caracteres, visible en el botón) " +
    "y 'mensaje' (frase canónica completa que el cliente 'diría' al elegirla, por ejemplo: 'Quiero un pollo broaster entero'). " +
    "No la uses para saludos, resúmenes de pedido ni confirmaciones.",
  parameters: {
    type: "object",
    properties: {
      texto: {
        type: "string",
        description:
          "Pregunta o frase breve que acompaña a los botones (máximo 300 caracteres). No enumeres las opciones aquí.",
      },
      opciones: {
        type: "array",
        minItems: MIN_OPTIONS,
        maxItems: MAX_OPTIONS,
        description: "Entre 2 y 3 opciones concretas para el cliente.",
        items: {
          type: "object",
          properties: {
            titulo: {
              type: "string",
              description:
                "Texto visible del botón (máximo 20 caracteres, puede incluir un emoji).",
            },
            mensaje: {
              type: "string",
              description:
                "Frase canónica que se procesará como respuesta del cliente al tocar el botón.",
            },
          },
          required: ["titulo", "mensaje"],
        },
      },
    },
    required: ["texto", "opciones"],
  },
  execute: async (args: any) => {
    const normalized = normalizeOrderOptions(args);
    if (!normalized.ok) {
      return {
        ok: false,
        error: normalized.error,
        instruccionParaIA:
          "No se enviaron botones. Corrige las opciones (2 o 3, con título de hasta 20 caracteres y mensaje canónico) o responde en texto.",
      };
    }

    return {
      ok: true,
      texto: normalized.texto,
      opciones: normalized.opciones,
      instruccionParaIA:
        "El sistema envía estos botones al cliente. No repitas las opciones en tu texto de acompañamiento.",
    };
  },
};
