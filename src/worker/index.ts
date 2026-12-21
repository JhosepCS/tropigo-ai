import { prisma } from "../lib/prisma";
import { runAgentChat } from "../lib/ai/agent";
import { analyzeImage, transcribeAudio, analyzePaymentReceipt, ReceiptAnalysis } from "../lib/ai/multimodal";
import { getAssistantConfig, buildSystemPrompt } from "../lib/ai/config-manager";
import { getRealDataContextPrompt } from "../lib/ai/tools";
import { buildCustomerMemoryPrompt } from "../lib/memory/customer-memory";
import { ensureConversationSession } from "../lib/memory/conversation-summary";
import { buildCustomerLocationPrompt } from "../lib/geo/delivery-center";
import { reverseGeocode } from "../lib/geo/reverse-geocode";
import { decodeLoyaltyQrFromImage } from "../lib/loyalty/qr-decode";
import {
  buildReceiptPromptBlock,
  registerReceiptPayment,
} from "../lib/payments/receipt-service";
import {
  buildLoyaltyCardPrompt,
  buildCustomerLoyaltyPrompt,
} from "../lib/loyalty/prompt";
import { extractLoyaltyCode } from "../lib/loyalty/code";
import { BaileysAdapter } from "../lib/whatsapp/baileys-adapter";
import {
  matchPendingOption,
  type PendingOption,
} from "../lib/whatsapp/order-options";
import { MediaDownloader } from "../lib/whatsapp/media-downloader";
import { isSafeExplicitConfirmation } from "../lib/orders/confirmation";
import { confirmAndCreateOrder } from "../lib/orders/order-service";
import { calculateRideFare, getRideFareConfig } from "../lib/rides/fare";
import { sanitizeAssistantReply, ensureEmoji } from "../lib/ai/response-format";
import { renderCatalogCard } from "../lib/catalog/card";
import { getAppUrl } from "../lib/app-url";
import QRCode from "qrcode";
import fs from "fs";
import path from "path";
import http from "http";
import pino from "pino";
import { randomBytes } from "crypto";

const sessionDir = process.env.WHATSAPP_SESSION_DIR || "./data/whatsapp_session";
const BATCH_DELAY_MS = Number(process.env.WHATSAPP_BATCH_DELAY_MS || 2500);
const AI_AUTO_RESUME_SECONDS = Math.max(
  5,
  Number(process.env.AI_AUTO_RESUME_SECONDS || 17)
);
const PERSIST_SESSION =
  process.env.WHATSAPP_SESSION_PERSIST === "true" ||
  process.env.NODE_ENV === "production";

type BatchItem = {
  kind: string;
  text: string;
  raw: any;
  location?: any;
  profileName?: string;
};

type MessageBuffer = {
  jid: string;
  phone: string;
  timer: NodeJS.Timeout;
  items: BatchItem[];
};

/**
 * Encuestas del menú principal enviadas por el bot. La encuesta es la opción
 * táctil más compatible con WhatsApp personal; al votar, desciframos el voto
 * con la clave del mensaje y lo convertimos en la opción elegida.
 */
type PollMenuEntry = {
  jid: string;
  phone: string;
  options: string[];
  secret: Buffer;
  creatorJid: string;
  createdAt: number;
};

const pollMenuRegistry = new Map<string, PollMenuEntry>();
const POLL_MENU_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Opciones enviadas por la IA con `mostrar_opciones`. Se guardan por teléfono
 * para traducir el botón, voto de encuesta o número (1-3) al mensaje canónico
 * de la opción antes de procesar la respuesta del cliente.
 */
type PendingOptionsEntry = {
  jid: string;
  phone: string;
  texto: string;
  opciones: PendingOption[];
  createdAt: number;
};

const pendingOptionsRegistry = new Map<string, PendingOptionsEntry>();
const PENDING_OPTIONS_TTL_MS = 30 * 60 * 1000;
const OPTION_POLL_TITLE_MAX_CHARS = 180;

function optionPhoneKey(phone: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits || String(phone || "").trim();
}

function cleanupPendingOptions(): void {
  const now = Date.now();
  for (const [key, entry] of pendingOptionsRegistry) {
    if (now - entry.createdAt > PENDING_OPTIONS_TTL_MS) {
      pendingOptionsRegistry.delete(key);
    }
  }
}

function rememberPendingOptions(
  phone: string,
  jid: string,
  texto: string,
  opciones: PendingOption[]
): void {
  cleanupPendingOptions();
  pendingOptionsRegistry.set(optionPhoneKey(phone), {
    jid,
    phone,
    texto,
    opciones: opciones.slice(0, 3),
    createdAt: Date.now(),
  });
}

function clearPendingOptions(phone: string): void {
  if (!phone) return;
  pendingOptionsRegistry.delete(optionPhoneKey(phone));
}

/**
 * Busca si el texto recibido corresponde a una opción pendiente (id `opt_N`,
 * número 1-3, título del botón o mensaje canónico). Si coincide, consume la
 * entrada y devuelve el mensaje canónico.
 */
function resolvePendingOption(
  phone: string,
  inputText: string
): PendingOption | null {
  cleanupPendingOptions();
  const key = optionPhoneKey(phone);
  const entry = pendingOptionsRegistry.get(key);
  if (!entry) return null;

  const raw = String(inputText || "").trim();
  if (!raw) return null;

  const matched = matchPendingOption(entry.opciones, raw);
  if (!matched) return null;

  pendingOptionsRegistry.delete(key);
  return matched;
}

const messageBuffer: Record<string, MessageBuffer> = {};
const processedIds = new Map<string, number>();
const autoResumeAttempts = new Map<string, { count: number; firstAt: number }>();

// Evita que el temporizador de 17 s y el barrido cada 5 s respondan dos veces
// el mismo chat al mismo tiempo.
const autoResumeInFlight = new Set<string>();

// Mensajes interactivos enviados que todavía no reciben acuse del servidor.
// WhatsApp a veces descarta los botones nativos (sobre todo en números
// personales); si no hay acuse, se manda el menú numerado como texto para que
// el cliente nunca quede sin respuesta.
const pendingButtonFallbacks = new Map<
  string,
  { jid: string; fallback: string; timer: NodeJS.Timeout }
>();

// Diagnóstico visible en /health para saber si el socket sigue recibiendo y
// enviando mensajes reales.
let lastInboundAt: string | null = null;
let lastOutboundAt: string | null = null;
let lastAckAt: string | null = null;
let lastButtonFormat: string | null = null;
let lastDisconnectCode: number | null = null;
let reconnectAttempts = 0;
let lastConnectionNote: string | null = null;
let currentQrDataUrl: string | null = null;
let currentQrAt: string | null = null;

function markButtonDelivered(id: string): void {
  const entry = pendingButtonFallbacks.get(id);
  if (!entry) return;
  clearTimeout(entry.timer);
  pendingButtonFallbacks.delete(id);
}

function scheduleButtonFallback(
  sock: any,
  id: string,
  jid: string,
  fallback: string
): void {
  const timer = setTimeout(async () => {
    const entry = pendingButtonFallbacks.get(id);
    if (!entry) return;
    pendingButtonFallbacks.delete(id);
    try {
      await sock.sendMessage(jid, { text: fallback });
      lastOutboundAt = new Date().toISOString();
      console.warn(
        `[Worker] Botones ${id} sin acuse de WhatsApp; se envió el menú numerado.`
      );
    } catch (error: any) {
      console.warn(
        "[Worker] No se pudo enviar el menú de respaldo:",
        error?.message || error
      );
    }
  }, 7000);
  pendingButtonFallbacks.set(id, { jid, fallback, timer });
}

function watchMessageAcks(sock: any): void {
  sock.ev.on("messages.update", (updates: any[]) => {
    for (const update of updates || []) {
      const id = update?.key?.id;
      const status = update?.update?.status;
      if (id && typeof status === "number" && status >= 2) {
        lastAckAt = new Date().toISOString();
        markButtonDelivered(id);
      }
    }
  });
}

/**
 * Evita bucles: si la IA vuelve a pedir un humano, no se reanuda más de dos
 * veces en 10 minutos para el mismo chat.
 */
function registerAutoResume(conversationId: string): boolean {
  const now = Date.now();
  const entry = autoResumeAttempts.get(conversationId);
  if (!entry || now - entry.firstAt > 10 * 60 * 1000) {
    autoResumeAttempts.set(conversationId, { count: 1, firstAt: now });
    return true;
  }
  if (entry.count >= 2) return false;
  entry.count += 1;
  return true;
}

let backgroundJobsStarted = false;
let reconnectTimer: NodeJS.Timeout | null = null;
let connectInProgress = false;
let activeSock: any = null;
// Se guarda el módulo de Baileys al conectar para poder generar mensajes
// interactivos (botones nativos) sin volver a importarlo.
let baileysLib: any = null;

function scheduleReconnect(delayMs = 5000) {
  if (reconnectTimer) return;
  reconnectAttempts += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectBaileys().catch((error) => {
      connectInProgress = false;
      console.error("[Worker] Fallo al reconectar:", error);
      scheduleReconnect(10_000);
    });
  }, delayMs);
}

function normalizePhone(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  return digits ? `+${digits}` : raw;
}

function isDuplicate(messageId: string): boolean {
  if (!messageId) return false;
  const now = Date.now();
  const seen = processedIds.get(messageId);
  if (seen && now - seen < 10 * 60 * 1000) return true;
  processedIds.set(messageId, now);
  return false;
}

function cleanupProcessedIds() {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, timestamp] of processedIds.entries()) {
    if (timestamp < cutoff) processedIds.delete(id);
  }
}

function readAuthFiles(): Record<string, string> {
  const files: Record<string, string> = {};
  if (!fs.existsSync(sessionDir)) return files;

  for (const name of fs.readdirSync(sessionDir)) {
    if (!name.endsWith(".json")) continue;
    if (!/^[A-Za-z0-9._-]+$/.test(name)) continue;
    // No persistir ratchets efímeros de chats individuales para evitar 'Bad MAC' por desincronización
    if (name.startsWith("session-")) continue;

    const fullPath = path.join(sessionDir, name);
    try {
      const stat = fs.statSync(fullPath);
      if (!stat.isFile() || stat.size > 2_000_000) continue;
      files[name] = fs.readFileSync(fullPath, "utf8");
    } catch {
      // Ignorar archivos que estén siendo escritos en este instante.
    }
  }

  return files;
}

/**
 * Restaura las credenciales de Baileys desde Supabase. Esto permite que el
 * worker viva en un hosting efímero (Render/Railway/Fly) sin perder la sesión
 * de WhatsApp ni tener que escanear el QR en cada reinicio.
 */
async function restoreBaileysSession() {
  if (!PERSIST_SESSION) return;

  try {
    const channel = await prisma.channel.findUnique({ where: { type: "whatsapp" } });
    if (!channel?.settingsJson) return;

    const settings = JSON.parse(channel.settingsJson);
    const files = settings?.baileysAuth;
    if (!files || typeof files !== "object") return;

    fs.mkdirSync(sessionDir, { recursive: true });
    let restored = 0;

    for (const [name, content] of Object.entries(files)) {
      if (typeof content !== "string") continue;
      if (!/^[A-Za-z0-9._-]+$/.test(name) || !name.endsWith(".json")) continue;
      // No restaurar sesiones de contacto individuales (ratchets) para evitar 'Bad MAC' por desincronización
      if (name.startsWith("session-")) continue;
      fs.writeFileSync(path.join(sessionDir, name), content, "utf8");
      restored++;
    }

    if (restored > 0) {
      console.log(`[Worker] Sesión de WhatsApp restaurada desde Supabase (${restored} archivos).`);
    }
  } catch (error) {
    console.error("[Worker] No se pudo restaurar la sesión de WhatsApp:", error);
  }
}

/**
 * Guarda las credenciales de Baileys en Supabase. Se llama con debounce
 * porque Baileys emite creds.update varias veces por minuto.
 */
async function persistBaileysSession() {
  if (!PERSIST_SESSION) return;

  try {
    const files = readAuthFiles();
    if (Object.keys(files).length === 0) return;

    const channel = await prisma.channel.findUnique({ where: { type: "whatsapp" } });
    let settings: any = {};
    try {
      settings = channel?.settingsJson ? JSON.parse(channel.settingsJson) : {};
    } catch {
      settings = {};
    }

    settings.baileysAuth = files;
    settings.baileysAuthUpdatedAt = new Date().toISOString();

    await prisma.channel.upsert({
      where: { type: "whatsapp" },
      update: { settingsJson: JSON.stringify(settings) },
      create: { type: "whatsapp", settingsJson: JSON.stringify(settings) },
    });
  } catch (error) {
    console.error("[Worker] No se pudo persistir la sesión de WhatsApp:", error);
  }
}

let persistTimer: NodeJS.Timeout | null = null;

function scheduleSessionPersist() {
  if (!PERSIST_SESSION) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistBaileysSession().catch(() => {});
  }, 2500);
}

/**
 * Borra las credenciales guardadas en Supabase. Se usa cuando WhatsApp cierra
 * la sesión desde el teléfono: si no se borran, el worker las restaura al
 * reconectar y queda atrapado en un bucle sin generar un QR nuevo.
 */
async function clearPersistedBaileysSession(): Promise<void> {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (!PERSIST_SESSION) return;

  try {
    const channel = await prisma.channel.findUnique({ where: { type: "whatsapp" } });
    if (!channel?.settingsJson) return;

    let settings: any = {};
    try {
      settings = JSON.parse(channel.settingsJson);
    } catch {
      return;
    }
    if (!settings?.baileysAuth) return;

    delete settings.baileysAuth;
    delete settings.baileysAuthUpdatedAt;
    await prisma.channel.update({
      where: { type: "whatsapp" },
      data: { settingsJson: JSON.stringify(settings) },
    });
    console.log("[Worker] Credenciales viejas de WhatsApp borradas de Supabase.");
  } catch (error: any) {
    console.error(
      "[Worker] No se pudieron borrar las credenciales viejas:",
      error?.message || error
    );
  }
}

function jidDigits(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  return value.split("@")[0].replace(/\D/g, "");
}

/**
 * WhatsApp puede entregar chats con un LID (identificador interno) en lugar
 * del teléfono. Para el CRM y los premios necesitamos el número real, así que
 * se priorizan senderPn/participantPn/remoteJidAlt y solo se usa el LID como
 * último recurso.
 */
function extractPhoneJid(message: any): string {
  const key = message?.key || {};
  const candidates = [
    key.senderPn,
    key.participantPn,
    key.remoteJidAlt,
    key.participantAlt,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.endsWith("@s.whatsapp.net")) {
      const digits = jidDigits(candidate);
      if (digits.length >= 8) return digits;
    }
  }
  const remote = key.remoteJid;
  if (typeof remote === "string" && remote.endsWith("@s.whatsapp.net")) {
    const digits = jidDigits(remote);
    if (digits.length >= 8) return digits;
  }
  return "";
}

function extractSenderLid(message: any): string {
  const key = message?.key || {};
  const candidates = [key.senderLid, key.participantLid];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.endsWith("@lid")) {
      const digits = jidDigits(candidate);
      if (digits) return digits;
    }
  }
  const remote = key.remoteJid;
  if (typeof remote === "string" && remote.endsWith("@lid")) {
    return jidDigits(remote);
  }
  return "";
}

function extractSenderPhone(message: any): string {
  const phone = extractPhoneJid(message);
  if (phone) return phone;
  const lid = extractSenderLid(message);
  if (lid) return lid;
  const remoteJid = message?.key?.remoteJid || "";
  return remoteJid.split("@")[0] || "desconocido";
}

type QuickIntent = "menu" | "market" | "taxi" | "gps" | "human";

/**
 * Normaliza el texto del cliente para reconocer atajos aunque escriba con
 * emojis, acentos, mayúsculas o "opción 1". Así el mismo mensaje se asocia
 * siempre a su chat y a la acción correcta.
 */
function normalizeIntentText(text: string): string {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/([0-9])\ufe0f?\u20e3/g, "$1")
    .replace(/[^a-z0-9#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function detectQuickIntent(text: string): QuickIntent | null {
  const normalized = normalizeIntentText(text);
  if (!normalized) return null;

  const cleaned = normalized
    .replace(/^(opcion|el|la|numero|nro|inciso)\s+/, "")
    .trim();

  const byNumber: Record<string, QuickIntent> = {
    "1": "menu",
    "2": "market",
    "3": "taxi",
    "4": "gps",
    "5": "human",
  };
  if (byNumber[cleaned]) return byNumber[cleaned];
  if (byNumber[normalized]) return byNumber[normalized];

  const first = cleaned.split(" ")[0];
  const aliases: Record<string, QuickIntent> = {
    menu: "menu",
    carta: "menu",
    precios: "menu",
    comida: "menu",
    restaurante: "menu",
    restaurantes: "menu",
    market: "market",
    mercado: "market",
    tienda: "market",
    abarrotes: "market",
    super: "market",
    supermercado: "market",
    taxi: "taxi",
    mototaxi: "taxi",
    moto: "taxi",
    torito: "taxi",
    carrera: "taxi",
    viaje: "taxi",
    ubicacion: "gps",
    gps: "gps",
    humano: "human",
    operador: "human",
    operadora: "human",
    persona: "human",
    reclamo: "human",
  };

  return aliases[first] || null;
}

function isPureGreeting(text: string): boolean {
  const normalized = normalizeIntentText(text);
  if (!normalized) return false;
  const words = normalized.split(" ");
  if (words.length > 3) return false;

  return /^(hola+|buenas|buenos|buen dia|buenos dias|buenas tardes|buenas noches|hey|saludos|inicio|empezar|ayuda|info|informacion|tropibot|tropigo)$/.test(
    normalized
  ) || /^(hola|buenas)\s+(tropibot|tropigo|amigo|buenas)$/.test(normalized);
}

const DEFAULT_QUICK_REPLIES = [
  { label: "🍕 Pedir comida", message: "menu", enabled: true },
  { label: "🛒 Mercado", message: "market", enabled: true },
  { label: "🛵 Mototaxi", message: "taxi", enabled: true },
];

function buildQuickMenu(
  quickReplies?: Array<{ label: string; message: string; enabled?: boolean }>
): string {
  const configured = (quickReplies || []).filter(
    (q) => q && q.enabled !== false && q.label?.trim() && q.message?.trim()
  );
  const active = (configured.length > 0 ? configured : DEFAULT_QUICK_REPLIES).slice(0, 3);

  const keycaps = ["1️⃣", "2️⃣", "3️⃣"];
  const lines = active.map(
    (q, idx) => `${keycaps[idx]} ${q.label.trim().slice(0, 20)}`
  );

  return (
    "🌴 *TropiGO* — ¿Qué deseas hoy?\n" +
    lines.join("\n") +
    "\n\n_Responde con el número (1-3) o escribe tu pedido._"
  );
}

function resolveWhatsAppImagePayload(
  urlOrPath: string
): { url: string } | Buffer | null {
  const value = (urlOrPath || "").trim();
  if (!value) return null;

  if (value.startsWith("data:image/")) {
    const base64 = value.split(",")[1];
    return base64 ? Buffer.from(base64, "base64") : null;
  }

  if (value.startsWith("/")) {
    const localPath = path.join(process.cwd(), "public", value.replace(/^\/+/, ""));
    if (fs.existsSync(localPath)) {
      try {
        return fs.readFileSync(localPath);
      } catch {
        return null;
      }
    }
    // Rutas dinámicas servidas por una API de Next (no son archivos en public).
    if (/^\/(api|uploads)\//i.test(value)) {
      return { url: `${getAppUrl()}${value}` };
    }
    // Archivo local inexistente: no se envía una imagen rota.
    return null;
  }

  if (/^https?:\/\//i.test(value)) {
    return { url: value };
  }

  return null;
}

function buildNumberedButtonsText(
  text: string,
  buttons: Array<{ id: string; title: string }>
): string {
  const lines = buttons
    .slice(0, 3)
    .map((button, index) => `👉 *${index + 1}.* ${button.title}`);
  return `${text}\n\n${lines.join("\n")}\n\n_Responde con el número (1-${Math.max(
    1,
    Math.min(3, buttons.length)
  )}) o escribe tu pedido._`;
}

type OutgoingButton = { id: string; title: string };

function normalizeOutgoingButtons(buttons: OutgoingButton[]): OutgoingButton[] {
  return (buttons || [])
    .filter((button) => button && button.title?.trim())
    .slice(0, 3)
    .map((button, index) => ({
      id: String(button.id || `quick_${index}`),
      title: button.title.trim().slice(0, 20),
    }));
}

function nativeFlowContent(body: string, buttons: OutgoingButton[]) {
  return {
    interactiveMessage: {
      body: { text: body },
      footer: { text: "TropiGO 🌴" },
      header: { title: "TropiGO", hasMediaAttachment: false },
      nativeFlowMessage: {
        buttons: buttons.map((button) => ({
          name: "quick_reply",
          buttonParamsJson: JSON.stringify({
            display_text: button.title,
            id: button.id,
          }),
        })),
        messageParamsJson: "{}",
        messageVersion: 1,
      },
    },
  };
}

function legacyButtonsContent(body: string, buttons: OutgoingButton[]) {
  return {
    buttonsMessage: {
      contentText: body,
      footerText: "TropiGO",
      headerType: 1,
      text: "TropiGO",
      buttons: buttons.map((button) => ({
        buttonId: button.id,
        buttonText: { displayText: button.title },
        type: 1,
      })),
    },
  };
}

function templateButtonsContent(body: string, buttons: OutgoingButton[]) {
  return {
    templateMessage: {
      hydratedTemplate: {
        hydratedTitleText: "TropiGO",
        hydratedContentText: body,
        hydratedFooterText: "TropiGO",
        hydratedButtons: buttons.map((button, index) => ({
          index: index + 1,
          quickReplyButton: {
            displayText: button.title,
            id: button.id,
          },
        })),
      },
    },
  };
}

/** Genera y envía un mensaje arbitrario de Baileys. Devuelve su id o null. */
async function relayContent(
  sock: any,
  jid: string,
  content: any
): Promise<string | null> {
  const lib = baileysLib;
  const userJid = sock?.user?.id;
  if (!lib?.generateWAMessageFromContent || !userJid) return null;

  const fullMessage = lib.generateWAMessageFromContent(jid, content, {
    userJid,
  });
  const messageId = fullMessage?.key?.id;
  if (!messageId) return null;

  await sock.relayMessage(jid, fullMessage.message, { messageId });
  lastOutboundAt = new Date().toISOString();
  return messageId;
}

/**
 * Intenta enviar botones táctiles probando los formatos que acepta WhatsApp,
 * en orden de compatibilidad. Devuelve el id del mensaje relayado o null.
 *
 * Nota: en un número personal WhatsApp puede descartar los botones aunque el
 * relay responda OK. Por eso el menú numerado de texto siempre se envía antes.
 */
async function trySendNativeButtons(
  sock: any,
  jid: string,
  body: string,
  buttons: OutgoingButton[]
): Promise<string | null> {
  const safeButtons = normalizeOutgoingButtons(buttons);
  if (safeButtons.length === 0) return null;

  const contextInfo = {
    deviceListMetadata: {},
    deviceListMetadataVersion: 2,
  };

  const attempts: Array<{
    name: string;
    build: () => any;
  }> = [
    {
      name: "nativeFlow",
      build: () => ({
        messageContextInfo: contextInfo,
        ...nativeFlowContent(body, safeButtons),
      }),
    },
    {
      name: "nativeFlow/viewOnce",
      build: () => ({
        viewOnceMessage: {
          message: {
            messageContextInfo: contextInfo,
            ...nativeFlowContent(body, safeButtons),
          },
        },
      }),
    },
    {
      name: "buttonsMessage",
      build: () => legacyButtonsContent(body, safeButtons),
    },
    {
      name: "templateMessage",
      build: () => templateButtonsContent(body, safeButtons),
    },
  ];

  for (const attempt of attempts) {
    try {
      const id = await relayContent(sock, jid, attempt.build());
      if (id) {
        lastButtonFormat = attempt.name;
        console.log(
          `[Worker] Botones enviados con formato "${attempt.name}" (${id}).`
        );
        return id;
      }
    } catch (error: any) {
      console.warn(
        `[Worker] Formato de botones "${attempt.name}" no disponible:`,
        error?.message || error
      );
    }
  }

  return null;
}

/**
 * Envía 3 botones nativos y programa un respaldo de texto si WhatsApp no
 * confirma el mensaje. Para el saludo se usa el modo "texto primero" y esta
 * función queda como intento opcional.
 */
async function sendButtonsOrText(
  sock: any,
  jid: string,
  text: string,
  buttons: Array<{ id: string; title: string }>,
  fallbackText?: string
): Promise<void> {
  const safeButtons = normalizeOutgoingButtons(buttons);

  if (safeButtons.length === 0) {
    await sock.sendMessage(jid, { text });
    return;
  }

  const fallback = fallbackText || buildNumberedButtonsText(text, safeButtons);
  const messageId = await trySendNativeButtons(sock, jid, text, safeButtons);

  if (messageId) {
    scheduleButtonFallback(sock, messageId, jid, fallback);
    return;
  }

  await sock.sendMessage(jid, { text: fallback });
  lastOutboundAt = new Date().toISOString();
}

/**
 * Envía el menú principal como encuesta de WhatsApp. Es la opción táctil más
 * compatible con números personales: el cliente toca una opción y el worker
 * recibe el voto cifrado.
 */
async function sendMenuPoll(
  sock: any,
  jid: string,
  phone: string,
  buttons: OutgoingButton[],
  title?: string
): Promise<boolean> {
  const lib = baileysLib;
  if (!lib?.jidNormalizedUser) return false;
  // La encuesta permite textos más largos que un botón nativo. Se usan las
  // etiquetas completas para que el voto coincida exactamente con quickReplies.
  const safeButtons = buttons
    .filter((button) => button && button.title?.trim())
    .map((button) => ({ ...button, title: button.title.trim() }))
    .slice(0, 3);
  if (safeButtons.length === 0) return false;

  const options = safeButtons.map((button) => button.title);
  const secret = randomBytes(32);
  const pollTitle =
    (title || "").replace(/\s+/g, " ").trim().slice(0, OPTION_POLL_TITLE_MAX_CHARS) ||
    "👋 TropiGO · ¿Qué deseas hoy?";

  try {
    const sent = await sock.sendMessage(jid, {
      poll: {
        name: pollTitle,
        values: options,
        selectableCount: 1,
        messageSecret: secret,
      },
    } as any);

    const id = sent?.key?.id;
    if (!id) return false;

    pollMenuRegistry.set(id, {
      jid,
      phone,
      options,
      secret,
      creatorJid: lib.jidNormalizedUser(sock.user?.id || ""),
      createdAt: Date.now(),
    });

    for (const [key, entry] of pollMenuRegistry) {
      if (Date.now() - entry.createdAt > POLL_MENU_TTL_MS) {
        pollMenuRegistry.delete(key);
      }
    }

    lastOutboundAt = new Date().toISOString();
    console.log(`[Worker] Menú táctil enviado como encuesta (${id}).`);
    return true;
  } catch (error: any) {
    console.warn(
      "[Worker] No se pudo enviar la encuesta del menú:",
      error?.message || error
    );
    return false;
  }
}

/**
 * Descifra el voto de una encuesta del menú y devuelve la opción elegida.
 * Baileys 6.7 no procesa pollUpdateMessage por sí solo, así que lo hacemos
 * aquí con la clave que guardamos al enviar la encuesta.
 */
async function resolvePollMenuSelection(
  message: any
): Promise<{ jid: string; phone: string; text: string } | null> {
  const update = message?.message?.pollUpdateMessage;
  if (!update?.vote) return null;

  const pollId = update.pollCreationMessageKey?.id;
  if (!pollId) return null;

  const entry = pollMenuRegistry.get(pollId);
  if (!entry) return null;

  const lib = baileysLib;
  if (!lib?.decryptPollVote || !lib?.sha256 || !lib?.jidNormalizedUser) {
    return null;
  }

  try {
    const voterJid = lib.jidNormalizedUser(
      message.key?.participant || message.key?.remoteJid || entry.jid
    );
    const vote = lib.decryptPollVote(update.vote, {
      pollEncKey: entry.secret,
      pollCreatorJid: entry.creatorJid,
      pollMsgId: pollId,
      voterJid,
    });

    const selectedHex = (vote?.selectedOptions || []).map((hash: any) =>
      Buffer.from(hash).toString("hex")
    );
    const selected = entry.options.find((option) =>
      selectedHex.includes(lib.sha256(option).toString("hex"))
    );

    if (!selected) return null;
    return { jid: entry.jid, phone: entry.phone, text: selected };
  } catch (error: any) {
    console.warn(
      "[Worker] No se pudo descifrar el voto de la encuesta:",
      error?.message || error
    );
    return null;
  }
}

function enqueueBatchItem(
  sock: any,
  jid: string,
  phone: string,
  item: BatchItem
): void {
  const existing = messageBuffer[phone];
  if (existing) {
    clearTimeout(existing.timer);
    existing.items.push(item);
    existing.timer = setTimeout(() => {
      const batch = messageBuffer[phone];
      delete messageBuffer[phone];
      if (batch) {
        processBatch(sock, batch.jid, batch.phone, batch.items).catch((error) =>
          console.error("[Worker] Error en lote:", error)
        );
      }
    }, BATCH_DELAY_MS);
    return;
  }

  messageBuffer[phone] = {
    jid,
    phone,
    items: [item],
    timer: setTimeout(() => {
      const batch = messageBuffer[phone];
      delete messageBuffer[phone];
      if (batch) {
        processBatch(sock, batch.jid, batch.phone, batch.items).catch((error) =>
          console.error("[Worker] Error en lote:", error)
        );
      }
    }, BATCH_DELAY_MS),
  };
}


async function sendButtonDiagnostics(
  sock: any,
  jid: string,
  buttons: OutgoingButton[]
): Promise<void> {
  const safeButtons = normalizeOutgoingButtons(buttons);
  if (safeButtons.length === 0) return;

  const header =
    "🧪 *Prueba de botones*\n" +
    "Te envío 4 formatos. Dime cuál muestra botones táctiles (A, B, C o D).";
  await sock.sendMessage(jid, { text: header });

  const variants: Array<{ label: string; build: () => any }> = [
    {
      label: "A · native flow",
      build: () => ({
        messageContextInfo: {
          deviceListMetadata: {},
          deviceListMetadataVersion: 2,
        },
        ...nativeFlowContent("Opción A: botones modernos", safeButtons),
      }),
    },
    {
      label: "B · botones clásicos",
      build: () => legacyButtonsContent("Opción B: botones clásicos", safeButtons),
    },
    {
      label: "C · plantilla",
      build: () => templateButtonsContent("Opción C: plantilla", safeButtons),
    },
  ];

  for (const variant of variants) {
    try {
      const id = await relayContent(sock, jid, variant.build());
      console.log(
        `[Worker] Diagnóstico ${variant.label}: ${id ? `enviado (${id})` : "sin id"}`
      );
    } catch (error: any) {
      console.warn(
        `[Worker] Diagnóstico ${variant.label} falló:`,
        error?.message || error
      );
    }
  }

  try {
    await sock.sendMessage(jid, {
      poll: {
        name: "Opción D · encuesta (táctil)",
        values: safeButtons.map((button) => button.title),
        selectableCount: 1,
      },
    });
    console.log("[Worker] Diagnóstico D · encuesta enviada.");
  } catch (error: any) {
    console.warn(
      "[Worker] Diagnóstico D · encuesta falló:",
      error?.message || error
    );
  }

  lastOutboundAt = new Date().toISOString();
}

async function saveOutboundMediaMessage(params: {
  conversationId: string;
  content: string;
  mediaType: "image" | "location";
  mediaUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  providerModel: string;
}): Promise<void> {
  try {
    await prisma.message.create({
      data: {
        conversationId: params.conversationId,
        sender: "ASSISTANT",
        content: params.content,
        mediaType: params.mediaType,
        mediaUrl: params.mediaUrl || null,
        latitude: params.latitude ?? null,
        longitude: params.longitude ?? null,
        providerModel: params.providerModel,
        latencyMs: 0,
      },
    });
    await prisma.conversation.update({
      where: { id: params.conversationId },
      data: { lastMessageAt: new Date() },
    });
  } catch (error: any) {
    console.warn(
      "[Worker] No se pudo guardar el multimedia en el CRM:",
      error?.message || error
    );
  }
}

async function sendVisualCatalogItems(
  sock: any,
  jid: string,
  items: Array<{
    id?: string;
    nombre: string;
    precio: string;
    descripcion?: string;
    comercio?: string;
    fotoUrl?: string | null;
  }>,
  conversationId?: string
): Promise<number> {
  let sentPhotos = 0;
  for (const item of items.slice(0, 4)) {
    if (!item.fotoUrl) continue;
    const imagePayload = resolveWhatsAppImagePayload(item.fotoUrl);
    if (!imagePayload) continue;
    const caption =
      `🍽️ *${item.nombre}* — *${item.precio}*\n` +
      (item.comercio ? `🏪 _${item.comercio}_\n` : "") +
      (item.descripcion ? `${item.descripcion.slice(0, 90)}\n` : "") +
      `👉 _Escribe el nombre para pedirlo._`;
    // La foto puede venir como data URL (pesada). En el CRM se guarda una URL
    // pública liviana para no duplicar la imagen en la base de datos.
    const mediaUrl =
      item.fotoUrl.startsWith("data:") && item.id
        ? `/api/public/product-image/${item.id}`
        : item.fotoUrl;
    try {
      await sock.sendMessage(jid, { image: imagePayload, caption: caption.trim() });
      sentPhotos++;
      if (conversationId) {
        await saveOutboundMediaMessage({
          conversationId,
          content: caption.trim(),
          mediaType: "image",
          mediaUrl,
          providerModel: "tool/catalogo-visual",
        });
      }
    } catch (err: any) {
      console.warn("[Worker] No se pudo enviar foto de producto:", err?.message || err);
    }
  }
  return sentPhotos;
}

async function sendLocationToChat(
  sock: any,
  jid: string,
  conversationId: string,
  ubicacion: any
): Promise<boolean> {
  const latitude = Number(ubicacion?.latitude);
  const longitude = Number(ubicacion?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;

  const nombre = String(ubicacion?.nombre || "TropiGO Ivirgarzama");
  const direccion = String(ubicacion?.direccion || "");

  try {
    await sock.sendMessage(jid, {
      location: {
        degreesLatitude: latitude,
        degreesLongitude: longitude,
        name: nombre,
        address: direccion,
      },
    });
    await saveOutboundMediaMessage({
      conversationId,
      content: direccion || nombre,
      mediaType: "location",
      latitude,
      longitude,
      providerModel: "tool/ubicacion",
    });
    return true;
  } catch (error: any) {
    console.warn("[Worker] No se pudo enviar la ubicación:", error?.message || error);
    return false;
  }
}

async function sendLoyaltyQrToChat(
  sock: any,
  jid: string,
  conversationId: string,
  data: any
): Promise<boolean> {
  const code = String(data?.codigo || "").trim();
  const payload = code;
  if (!payload) return false;

  const name = String(data?.nombre || "").trim();
  const isGenericName = !name || /^Cliente WhatsApp/i.test(name);
  const stamps = Number(data?.sellos || 0);
  const needed = Number(data?.sellosParaPremio || 0);
  const firstPrizeAt = Number(data?.primeraRuletaEnElServicio || 0);

  const caption =
    `🎁 *${isGenericName ? "Tu tarjeta TropiGO" : `Tarjeta de ${name}`}*\n` +
    `Código ${code} · ${stamps}/${needed} sellos\n` +
    (firstPrizeAt > 0 ? `Primera ruleta en el servicio ${firstPrizeAt}.\n` : "") +
    `Muestra este QR o tu código ${code} en caja para sumar sellos y canjear premios.`;

  try {
    const buffer = await QRCode.toBuffer(payload, {
      width: 900,
      margin: 3,
      errorCorrectionLevel: "H",
      color: { dark: "#0F172A", light: "#FFFFFF" },
    });
    const dataUrl = await QRCode.toDataURL(payload, {
      width: 420,
      margin: 2,
      errorCorrectionLevel: "H",
      color: { dark: "#0F172A", light: "#FFFFFF" },
    });
    await sock.sendMessage(jid, { image: buffer, caption });
    await saveOutboundMediaMessage({
      conversationId,
      content: caption,
      mediaType: "image",
      mediaUrl: dataUrl,
      providerModel: "tool/fidelidad-qr",
    });
    return true;
  } catch (error: any) {
    console.warn("[Worker] No se pudo enviar el QR de fidelidad:", error?.message || error);
    return false;
  }
}

async function sendImageToChat(
  sock: any,
  jid: string,
  conversationId: string,
  imageUrl: string,
  caption: string,
  providerModel: string
): Promise<boolean> {
  const payload = resolveWhatsAppImagePayload(imageUrl);
  if (!payload) return false;

  try {
    await sock.sendMessage(jid, { image: payload, caption });
    await saveOutboundMediaMessage({
      conversationId,
      content: caption,
      mediaType: "image",
      mediaUrl: imageUrl,
      providerModel,
    });
    return true;
  } catch (error: any) {
    console.warn("[Worker] No se pudo enviar la imagen:", error?.message || error);
    return false;
  }
}

async function sendCatalogCardToChat(
  sock: any,
  jid: string,
  conversationId: string | undefined,
  items: Array<{ nombre: string; precio: string; comercio?: string | null }>,
  providerModel = "quick-action/catalog-card"
): Promise<boolean> {
  const list = (items || []).filter((item) => item?.nombre?.trim()).slice(0, 8);
  if (list.length === 0) return false;

  try {
    const buffer = await renderCatalogCard(list, {
      businessName: "TropiGO",
      subtitle: "Catálogo de hoy · precios en Bs.",
    });
    const caption =
      "🛒 *Catálogo de hoy* · precios en Bs.\nEscribe el producto que quieres.";
    await sock.sendMessage(jid, { image: buffer, caption });
    lastOutboundAt = new Date().toISOString();
    if (conversationId) {
      await saveOutboundMediaMessage({
        conversationId,
        content: caption,
        mediaType: "image",
        mediaUrl: `${getAppUrl()}/api/public/catalog-card`,
        providerModel,
      });
    }
    return true;
  } catch (error: any) {
    console.warn(
      "[Worker] No se pudo generar la tarjeta del catálogo:",
      error?.message || error
    );
    return false;
  }
}

async function sendLiveCatalogToWhatsApp(
  sock: any,
  jid: string,
  conversationId?: string,
  options?: { marketOnly?: boolean }
): Promise<string> {
  const marketFilter = {
    isOpen: true,
    OR: [
      { category: { contains: "mercado", mode: "insensitive" as const } },
      { category: { contains: "abarrote", mode: "insensitive" as const } },
      { name: { contains: "mercado", mode: "insensitive" as const } },
      { name: { contains: "market", mode: "insensitive" as const } },
      { name: { contains: "despensa", mode: "insensitive" as const } },
    ],
  };

  const products = await prisma.product.findMany({
    where: {
      isAvailable: true,
      merchant: options?.marketOnly ? marketFilter : { isOpen: true },
    },
    include: {
      merchant: { select: { name: true } },
      images: { select: { imageUrl: true }, take: 1 },
    },
    orderBy: [{ order: "asc" }, { price: "asc" }],
    take: 40,
  });

  // Las fotos primero: en PostgreSQL un ORDER BY ... DESC deja los NULL al
  // inicio, por eso se ordena en memoria antes de recortar.
  products.sort((a, b) => {
    const aHas = Boolean(a.images[0]?.imageUrl || a.imageUrl);
    const bHas = Boolean(b.images[0]?.imageUrl || b.imageUrl);
    if (aHas !== bHas) return aHas ? -1 : 1;
    return a.order - b.order || a.price - b.price;
  });

  const visualItems = products
    .slice(0, 8)
    .map((p) => ({
      id: p.id,
      nombre: p.name.replace(/^\[DEMO\]\s*/i, ""),
      precio: `${p.price.toFixed(0)} Bs.`,
      descripcion: p.description || "",
      comercio: p.merchant.name.replace(/^\[DEMO\]\s*/i, ""),
      fotoUrl: p.images[0]?.imageUrl || p.imageUrl || null,
    }));

  const photosSent = await sendVisualCatalogItems(
    sock,
    jid,
    visualItems,
    conversationId
  );

  // Si los productos todavía no tienen fotos, se genera una tarjeta PNG del
  // catálogo para que el cliente reciba una imagen real (no solo texto).
  const cardSent =
    photosSent === 0
      ? await sendCatalogCardToChat(sock, jid, conversationId, visualItems)
      : false;

  const listLines = visualItems
    .slice(0, 5)
    .map((item) => `• *${item.nombre}* (${item.comercio}) — *${item.precio}*`)
    .join("\n");

  const summaryMsg =
    (photosSent > 0
      ? `📸 Te envié ${photosSent} productos con foto y precio.\n`
      : cardSent
        ? "🖼️ Te envié el catálogo en imagen.\n"
        : `🛍️ *Catálogo disponible hoy:*\n${listLines}\n`) +
    `\n🛒 Te envío el catálogo con fotos por aquí.\n` +
    `¿Cuál te gustaría pedir?`;

  await sock.sendMessage(jid, { text: summaryMsg });
  return summaryMsg;
}

async function buildQuickReply(intent: QuickIntent): Promise<{
  text: string;
  handoff: boolean;
}> {
  switch (intent) {
    case "menu":
      return {
        handoff: false,
        text:
          "🍔 *Menú de hoy*\n" +
          "• Broaster 18 Bs\n" +
          "• Hamburguesa 25 Bs\n" +
          "• Silpancho 20 Bs\n" +
          "• Pique macho 45 Bs\n\n" +
          "¿Cuál quieres? Te envío las fotos por aquí.",
      };
    case "market":
      return {
        handoff: false,
        text:
          "🛒 *TropiGO Market*\n" +
          "Abarrotes, bebidas, lácteos y carnes frescas.\n" +
          "Te envío el catálogo por aquí.\n\n" +
          "¿Qué necesitas?",
      };
    case "taxi": {
      const fareConfig = await getRideFareConfig();
      const motoFare = calculateRideFare({
        vehicleType: "MOTO",
        config: fareConfig,
      }).fare;
      const toritoFare = calculateRideFare({
        vehicleType: "TORITO",
        config: fareConfig,
      }).fare;
      return {
        handoff: false,
        text:
          "🛵 *TropiTaxi*\n" +
          `Moto desde ${motoFare.toFixed(0)} Bs · Torito desde ${toritoFare.toFixed(
            0
          )} Bs.\n\n` +
          "Dime: ¿desde dónde y hacia dónde vas?",
      };
    }
    case "gps":
      return {
        handoff: false,
        text:
          "📍 *Tu ubicación*\n" +
          "Abre el clip 📎 o el (+), elige *Ubicación* y toca *Enviar mi ubicación actual*.\n\n" +
          "Así te encontramos rápido.",
      };
    case "human":
    default:
      return {
        handoff: true,
        text:
          "👤 *Operador humano*\n" +
          "Pausé mis respuestas y avisé al equipo de despacho.\n" +
          "Si no responden en 17 segundos, retomo la atención automáticamente.",
      };
  }
}

/**
 * Compuerta de confirmación del canal Baileys.
 *
 * Replica la regla del webhook de Meta: el pedido solo se crea si el cliente
 * confirmó explícitamente, existe una cotización pendiente y el resumen ya fue
 * mostrado. El modelo de IA no puede autorizar un pedido por sí solo.
 */
async function tryConfirmPendingOrder(
  customerId: string,
  conversationId: string
) {
  const pendingQuote = await prisma.orderQuote.findFirst({
    where: {
      customerId,
      conversationId,
      status: "PENDIENTE",
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!pendingQuote) return null;

  const summaryShown = Boolean(
    await prisma.message.findFirst({
      where: {
        conversationId,
        sender: "ASSISTANT",
        createdAt: { gte: pendingQuote.createdAt },
        OR: [
          { content: { contains: "RESUMEN DE TU PEDIDO" } },
          { content: { contains: pendingQuote.totalAmount.toFixed(2) } },
        ],
      },
      select: { id: true },
    })
  );

  const lastAssistantMessage = await prisma.message.findFirst({
    where: { conversationId, sender: "ASSISTANT" },
    orderBy: { createdAt: "desc" },
    select: { content: true },
  });

  const askedConfirmation = Boolean(
    lastAssistantMessage && /confirm/i.test(lastAssistantMessage.content)
  );

  if (!summaryShown || !askedConfirmation) return null;

  return confirmAndCreateOrder(
    { quoteId: pendingQuote.id },
    {
      customerId,
      conversationId,
      confirmationVerified: true,
      source: "WHATSAPP",
    }
  );
}

async function getOrCreateCustomer(
  phone: string,
  profileName?: string,
  whatsappLid?: string
) {
  const e164 = normalizePhone(phone);
  const digits = phone.replace(/\D/g, "");
  const or: Array<Record<string, string>> = [{ phone: e164 }, { phone }];
  if (digits) or.push({ phone: digits });
  if (whatsappLid) or.push({ whatsappLid });

  let customer = await prisma.customer.findFirst({ where: { OR: or } });

  if (!customer) {
    customer = await prisma.customer.create({
      data: {
        phone: e164,
        whatsappLid: whatsappLid || null,
        name: profileName?.trim() || `Cliente WhatsApp (${e164})`,
      },
    });
    return customer;
  }

  const data: {
    name?: string;
    whatsappLid?: string;
    phone?: string;
  } = {};

  if (
    profileName?.trim() &&
    (!customer.name || customer.name.startsWith("Cliente WhatsApp"))
  ) {
    data.name = profileName.trim();
  }
  if (whatsappLid && customer.whatsappLid !== whatsappLid) {
    data.whatsappLid = whatsappLid;
  }

  // Si el registro se creó con un LID como "teléfono", lo corregimos cuando
  // WhatsApp ya entrega el número real. Los teléfonos E.164 tienen a lo sumo
  // 13 dígitos; los LID son mucho más largos.
  const storedDigits = customer.phone.replace(/\D/g, "");
  if (
    digits &&
    storedDigits !== digits &&
    storedDigits.length > 13 &&
    digits.length <= 13
  ) {
    data.phone = e164;
  }

  if (Object.keys(data).length === 0) return customer;

  try {
    customer = await prisma.customer.update({
      where: { id: customer.id },
      data,
    });
  } catch (error) {
    // El teléfono real ya puede pertenecer a otro cliente. En ese caso se
    // conserva el registro actual y solo se guarda el LID.
    if (data.phone) {
      delete data.phone;
      if (Object.keys(data).length > 0) {
        customer = await prisma.customer.update({
          where: { id: customer.id },
          data,
        });
      }
    } else {
      throw error;
    }
  }

  return customer;
}

async function buildUserContent(sock: any, items: BatchItem[]) {
  const parts: string[] = [];
  let mediaType = "text";
  let transcription: string | null = null;
  let location: { latitude: number; longitude: number } | null = null;
  let locationLabel: string | null = null;
  const receiptAnalyses: ReceiptAnalysis[] = [];

  for (const item of items) {
    if (item.kind === "text") {
      if (item.text?.trim()) parts.push(item.text.trim());
      continue;
    }

    if (item.kind === "location" && item.location) {
      location = {
        latitude: item.location.latitude,
        longitude: item.location.longitude,
      };
      locationLabel =
        item.location.address?.trim() ||
        (await reverseGeocode(
          item.location.latitude,
          item.location.longitude
        )) ||
        null;
      parts.push(
        `[Ubicación GPS compartida: Lat ${item.location.latitude}, Lng ${item.location.longitude}` +
          `${locationLabel ? ` - ${locationLabel}` : ""}]`
      );
      continue;
    }

    if (item.kind === "audio" || item.kind === "image" || item.kind === "document") {
      mediaType = item.kind;
      const media = await MediaDownloader.download(sock, item.raw);

      if (!media) {
        if (item.kind === "audio") {
          parts.push(
            "[Nota de voz que no se pudo descargar. Discúlpate y pide al cliente que repita o escriba.]"
          );
        } else if (item.kind === "image") {
          parts.push(
            "[Imagen que no se pudo descargar. Discúlpate y pide al cliente que describa lo que necesita.]"
          );
        } else {
          parts.push(`[Documento: ${item.text || "adjunto"}]`);
        }
        continue;
      }

      if (item.kind === "audio") {
        const result = await transcribeAudio(media.buffer, media.mimeType);
        if (result.text) {
          transcription = result.text;
          parts.push(`[Nota de voz transcrita literalmente]: "${result.text}"`);
        } else {
          parts.push(
            "[Nota de voz que no se pudo transcribir. Discúlpate y pide al cliente que repita o escriba.]"
          );
        }
      } else if (item.kind === "image") {
        const decodedQr = await decodeLoyaltyQrFromImage(media.buffer);
        const loyaltyBlock = decodedQr
          ? await buildLoyaltyCardPrompt(decodedQr.code)
          : null;
        const result = await analyzeImage(media.buffer, media.mimeType, item.text);
        const receiptHints =
          /comprobante|pago|transferencia|tigo|yape|zas|altoke|qr|monto|banco|referencia/i;
        if (
          receiptHints.test(`${item.text || ""} ${result.text || ""}`)
        ) {
          receiptAnalyses.push(
            await analyzePaymentReceipt(media.buffer, media.mimeType)
          );
        }
        if (result.text) {
          parts.push(
            `${item.text ? `El cliente escribió: "${item.text}".\n` : ""}` +
              `Contenido detectado en la imagen: ${result.text}`
          );
        } else {
          parts.push(
            "[Imagen que no se pudo analizar. Discúlpate y pide al cliente que describa lo que necesita.]"
          );
        }
        if (loyaltyBlock) parts.push(loyaltyBlock);
      } else {
        parts.push(`[Documento: ${item.text || "adjunto"}]`);
      }
    }
  }

  return {
    content: parts.join("\n").trim(),
    mediaType,
    transcription,
    location,
    locationLabel,
    receiptAnalyses,
  };
}

/**
 * Construye el JID correcto para responder. Los LID de WhatsApp tienen 14-15
 * dígitos; los teléfonos internacionales, hasta 13.
 */
function buildJidForPhone(phone: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.length >= 14 ? `${digits}@lid` : `${digits}@s.whatsapp.net`;
}

function extractJidFromPayload(raw: string | null): string | null {
  try {
    const parsed = raw ? JSON.parse(raw) : {};
    const jid = typeof parsed?.jid === "string" ? parsed.jid : "";
    return jid.includes("@") ? jid : null;
  } catch {
    return null;
  }
}

function normalizeLidJid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.endsWith("@lid")) return trimmed;
  if (trimmed.includes("@")) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 12) return null;
  return `${digits}@lid`;
}

/**
 * Resuelve el JID correcto para un envío en frío (verificación, avisos, etc.).
 *
 * WhatsApp migró muchas cuentas a LID (...@lid). Baileys 6.7 responde
 * "bad-request" al enviar a `@s.whatsapp.net` cuando la cuenta usa LID, aunque
 * el número exista. Primero se reutiliza el LID guardado de un chat entrante;
 * si no hay, se consulta WhatsApp por USync; y como último recurso se intenta
 * el JID telefónico clásico.
 */
async function resolveOutboundJid(sock: any, rawPhone: unknown): Promise<string> {
  const raw = String(rawPhone || "").trim();
  if (!raw) return "";
  if (/@(lid|s\.whatsapp\.net|g\.us)$/i.test(raw)) return raw;

  let digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 8 && digits.startsWith("7")) digits = `591${digits}`;

  // 1) LID ya guardado desde un chat entrante del cliente.
  try {
    const customer = await prisma.customer.findUnique({
      where: { phone: `+${digits}` },
      select: { whatsappLid: true },
    });
    const savedLid = normalizeLidJid(customer?.whatsappLid);
    if (savedLid) return savedLid;
  } catch (error: any) {
    console.warn(
      "[Worker] No se pudo consultar el LID guardado:",
      error?.message || error
    );
  }

  // 2) Resolver el LID directamente con WhatsApp (USync), con timeout corto
  // para no agotar el tiempo de espera de quien llama al worker.
  if (typeof sock?.onWhatsApp === "function") {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const lookup = sock.onWhatsApp(digits) as Promise<
        Array<{ jid?: unknown; exists?: unknown; lid?: unknown }> | undefined
      >;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("timeout resolviendo LID")),
          5000
        );
      });
      const result = await Promise.race([lookup, timeout]);
      const info = Array.isArray(result) ? result[0] : null;
      const lid = normalizeLidJid(info?.lid);
      if (lid) return lid;
      if (typeof info?.jid === "string" && info.jid.endsWith("@lid")) {
        return info.jid;
      }
    } catch (error: any) {
      console.warn(
        "[Worker] No se pudo resolver el LID por USync:",
        error?.message || error
      );
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return `${digits}@s.whatsapp.net`;
}

async function processBatch(
  sock: any,
  jid: string,
  phone: string,
  items: BatchItem[],
  options: { skipCustomerPersist?: boolean; autoResumed?: boolean } = {}
) {
  try {
    // Las opciones pendientes pertenecen al turno anterior. Si el cliente no
    // eligió ninguna (ya se habría resuelto en messages.upsert), se descartan.
    clearPendingOptions(phone);

    const business = await prisma.businessProfile.findFirst();

    const profileName = items.find((item) => item.profileName)?.profileName;
    const whatsappLid =
      extractSenderLid(items.find((item) => item.raw)?.raw) || undefined;
    const customer = await getOrCreateCustomer(phone, profileName, whatsappLid);
    const conversation = await ensureConversationSession(customer.id, "WHATSAPP");

    // Aunque el asistente esté apagado, el mensaje debe guardarse para que el
    // chat aparezca en el CRM y un operador pueda responderlo.
    if (business && !business.assistantEnabled) {
      if (!options.skipCustomerPersist) {
        const rawText =
          items
            .map((item) => item.text?.trim())
            .filter(Boolean)
            .join("\n") || "[Mensaje multimedia]";

        await prisma.message.create({
          data: {
            conversationId: conversation.id,
            sender: "CUSTOMER",
            content: rawText,
            mediaType: items.some((item) => item.kind !== "text")
              ? items[0].kind
              : "text",
            rawPayload: JSON.stringify({
              source: "baileys",
              jid,
              messageIds: items
                .map((item) => item.raw?.key?.id)
                .filter(Boolean),
            }),
          },
        });
      }
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: new Date() },
      });
      return;
    }

    if (conversation.status === "HUMAN_TAKEOVER") {
      const firstText = normalizeIntentText(items[0]?.text || "");
      if (
        firstText === "#ia" ||
        firstText === "#bot" ||
        firstText === "reanudar" ||
        firstText === "activar ia"
      ) {
        await prisma.conversation.update({
          where: { id: conversation.id },
          data: { status: "AI_ACTIVE" },
        });
        await sock.sendMessage(jid, {
          text: "🤖 *TropiBot reactivado.* ¿En qué te ayudo? Escribe *menú* para ver las opciones.",
        });
        return;
      }

      // Guardar el mensaje del cliente aunque el operador tenga el control.
      // Así el CRM siempre muestra el mensaje en el chat correcto.
      const rawText =
        items
          .map((item) => item.text?.trim())
          .filter(Boolean)
          .join("\n") || "[Mensaje multimedia]";

      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          sender: "CUSTOMER",
          content: rawText,
          mediaType: items.some((item) => item.kind !== "text")
            ? items[0].kind
            : "text",
          rawPayload: JSON.stringify({
            source: "baileys",
            jid,
            messageIds: items
              .map((item) => item.raw?.key?.id)
              .filter(Boolean),
          }),
        },
      });
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: new Date() },
      });

      // Reanudación automática: si el operador no responde en
      // AI_AUTO_RESUME_SECONDS (17 s por defecto), TropiBot retoma el chat.
      setTimeout(async () => {
        if (autoResumeInFlight.has(conversation.id)) return;
        autoResumeInFlight.add(conversation.id);
        try {
          const fresh = await prisma.conversation.findUnique({
            where: { id: conversation.id },
            select: { status: true },
          });
          if (!fresh || fresh.status !== "HUMAN_TAKEOVER") return;

          const business = await prisma.businessProfile.findFirst({
            select: { assistantEnabled: true },
          });
          if (business && !business.assistantEnabled) return;

          const lastMessage = await prisma.message.findFirst({
            where: { conversationId: conversation.id },
            orderBy: { createdAt: "desc" },
            select: { sender: true, createdAt: true },
          });
          if (!lastMessage || lastMessage.sender !== "CUSTOMER") return;

          const operatorReply = await prisma.message.findFirst({
            where: {
              conversationId: conversation.id,
              sender: "OPERATOR",
              createdAt: { gte: lastMessage.createdAt },
            },
            select: { id: true },
          });
          if (operatorReply) return;
          if (!registerAutoResume(conversation.id)) return;

          await prisma.conversation.update({
            where: { id: conversation.id },
            data: { status: "AI_ACTIVE" },
          });
          await prisma.handoffHistory
            .create({
              data: {
                conversationId: conversation.id,
                reason: `Sin respuesta del operador en ${AI_AUTO_RESUME_SECONDS} segundos. TropiBot retomó la atención.`,
                action: "AUTO_RESUME",
              },
            })
            .catch(() => {});

          await processBatch(sock, jid, phone, items, {
            skipCustomerPersist: true,
            autoResumed: true,
          });
        } catch (resumeError: any) {
          console.error(
            "[Worker] No se pudo reanudar la IA automáticamente:",
            resumeError?.message || resumeError
          );
        } finally {
          autoResumeInFlight.delete(conversation.id);
        }
      }, AI_AUTO_RESUME_SECONDS * 1000);

      console.log(
        `[Worker] Chat ${conversation.id} en atención humana. TropiBot retomará en ${AI_AUTO_RESUME_SECONDS}s si no hay respuesta.`
      );
      return;
    }

    let { content, mediaType, transcription, location, locationLabel, receiptAnalyses } =
      await buildUserContent(sock, items);

    if (!content) return;

    if (location) {
      await prisma.customer.update({
        where: { id: customer.id },
        data: {
          savedLatitude: location.latitude,
          savedLongitude: location.longitude,
          ...(locationLabel ? { lastLocationLabel: locationLabel } : {}),
        },
      });
    }

    for (const analysis of receiptAnalyses) {
      if (!analysis.isReceipt) continue;
      try {
        const receiptResult = await registerReceiptPayment({
          customerId: customer.id,
          analysis,
        });
        const receiptBlock = buildReceiptPromptBlock(receiptResult);
        if (receiptBlock) {
          content = `${content}\n\n${receiptBlock}`;
        }
      } catch (receiptError: any) {
        console.error(
          "[Worker] No se pudo registrar el comprobante:",
          receiptError?.message || receiptError
        );
      }
    }

    const typedLoyaltyCode = extractLoyaltyCode(content);
    if (typedLoyaltyCode && !content.includes("[TARJETA DE FIDELIDAD DETECTADA")) {
      const loyaltyBlock = await buildLoyaltyCardPrompt(typedLoyaltyCode);
      if (loyaltyBlock) {
        content = `${content}\n\n${loyaltyBlock}`;
      }
    }

    if (!options.skipCustomerPersist) {
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          sender: "CUSTOMER",
          content,
          mediaType,
          transcription,
          latitude: location?.latitude ?? null,
          longitude: location?.longitude ?? null,
          rawPayload: JSON.stringify({
            source: "baileys",
            jid,
            messageIds: items.map((item) => item.raw?.key?.id).filter(Boolean),
          }),
        },
      });
    }

    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date() },
    });

    // =========================================================================
    // ATAJOS RÁPIDOS (0 tokens), SALUDO Y CONFIRMACIÓN DE PEDIDO
    // =========================================================================
    // Se evalúa solo lo que escribió el cliente, no los bloques técnicos que
    // agrega el sistema (comprobantes, fidelidad, etc.).
    const customerText = items
      .map((item) => item.text?.trim())
      .filter(Boolean)
      .join("\n")
      .trim();

    const assistantConfig = await getAssistantConfig();
    const configuredQuickReplies = (assistantConfig.quickReplies || [])
      .filter((q) => q && q.enabled !== false && q.label?.trim() && q.message?.trim())
      .slice(0, 3);
    // Si el CRM no tiene botones configurados, se usan los tres atajos por
    // defecto. Así los botones nativos y el menú numerado siempre coinciden.
    const activeQuickReplies =
      configuredQuickReplies.length > 0
        ? configuredQuickReplies
        : DEFAULT_QUICK_REPLIES;

    // Si el cliente responde 1, 2, 3 o el título del botón configurado en el CRM
    const normQuick = normalizeIntentText(customerText).replace(/^(opcion|el|la|numero|nro)\s+/, "").trim();
    let matchedQuickButton =
      /^[1-3]$/.test(normQuick) ? activeQuickReplies[Number(normQuick) - 1] : undefined;
    // Los botones nativos devuelven su id (quick_0, quick_1, quick_2) o el
    // texto visible. Se aceptan ambos formatos.
    if (!matchedQuickButton && /^quick\s*[0-2]$/.test(normQuick)) {
      const index = Number(normQuick.replace(/\D/g, ""));
      matchedQuickButton = activeQuickReplies[index];
    }
    if (!matchedQuickButton && normQuick) {
      matchedQuickButton = activeQuickReplies.find(
        (q) => normalizeIntentText(q.label) === normQuick
      );
    }

    const intent = detectQuickIntent(customerText);

    if (
      (matchedQuickButton &&
        /(comida|menu|menú|catalogo|catálogo|restaurante|plato)/i.test(
          `${matchedQuickButton.label} ${matchedQuickButton.message}`
        )) ||
      (!matchedQuickButton && intent === "menu")
    ) {
      const catalogReply = await sendLiveCatalogToWhatsApp(
        sock,
        jid,
        conversation.id
      );
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          sender: "ASSISTANT",
          content: catalogReply,
          providerModel: "quick-action/catalog-visual",
          tokensUsed: 0,
          latencyMs: 30,
        },
      });
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: new Date() },
      });
      return;
    }

    if (!matchedQuickButton && intent === "market") {
      const catalogReply = await sendLiveCatalogToWhatsApp(
        sock,
        jid,
        conversation.id,
        { marketOnly: true }
      );
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          sender: "ASSISTANT",
          content: catalogReply,
          providerModel: "quick-action/market-visual",
          tokensUsed: 0,
          latencyMs: 30,
        },
      });
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: new Date() },
      });
      return;
    }

    if (!matchedQuickButton && intent) {
      const quick = await buildQuickReply(intent);
      await sock.sendMessage(jid, { text: quick.text });
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          sender: "ASSISTANT",
          content: quick.text,
          providerModel: "quick-action/instant",
          tokensUsed: 0,
          latencyMs: 15,
        },
      });
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: {
          lastMessageAt: new Date(),
          ...(quick.handoff ? { status: "HUMAN_TAKEOVER" } : {}),
        },
      });
      if (quick.handoff) {
        await prisma.handoffHistory
          .create({
            data: {
              conversationId: conversation.id,
              reason: "Cliente seleccionó opción 5 (Atención Humana) en WhatsApp.",
              action: "TAKEOVER",
            },
          })
          .catch(() => {});
      }
      return;
    }

    // Saludo simple: menú dinámico desde quickReplies del CRM (0 tokens).
    // Se envían 3 botones nativos (native flow) y, si no hay acuse o el relay
    // falla, se manda el menú numerado como respaldo.
    if (isPureGreeting(customerText)) {
      const menu = buildQuickMenu(assistantConfig.quickReplies);
      const menuButtons =
        activeQuickReplies.length > 0
          ? activeQuickReplies.map((q, index) => ({
              id: `quick_${index}`,
              title: q.label.trim(),
            }))
          : [
              { id: "quick_0", title: "🍕 Pedir comida" },
              { id: "quick_1", title: "🛵 Mototaxi" },
              { id: "quick_2", title: "🎁 Mi tarjeta" },
            ];

      // 1) Botones nativos: al tocar, WhatsApp envía la opción directamente.
      // Si el número personal los descarta, se cae a la encuesta táctil y, por
      // último, al menú numerado de texto.
      const greetingBody = "👋 *TropiGO* · ¿Qué deseas hoy?";
      const greetingId = await trySendNativeButtons(
        sock,
        jid,
        greetingBody,
        menuButtons
      );
      if (greetingId) {
        scheduleButtonFallback(sock, greetingId, jid, menu);
      } else {
        const pollSent = await sendMenuPoll(sock, jid, phone, menuButtons);
        if (!pollSent) {
          await sock.sendMessage(jid, { text: menu });
          lastOutboundAt = new Date().toISOString();
        }
      }

      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          sender: "ASSISTANT",
          content: menu,
          providerModel: "quick-action/greeting",
          tokensUsed: 0,
          latencyMs: 5,
        },
      });
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: new Date() },
      });
      return;
    }

    if (matchedQuickButton) {
      // Si el botón seleccionado era un mensaje canónico personalizado (ej. Fidelidad),
      // actualizamos el último mensaje en memoria para que la IA reciba el mensaje canónico.
      await prisma.message.updateMany({
        where: {
          conversationId: conversation.id,
          sender: "CUSTOMER",
          content,
        },
        data: { content: matchedQuickButton.message },
      }).catch(() => {});
    }

    // Confirmación explícita: el pedido se crea en el servidor, no por el
    // modelo. Esta es la pieza que faltaba en el canal Baileys.
    if (isSafeExplicitConfirmation(customerText)) {
      const creation = await tryConfirmPendingOrder(customer.id, conversation.id);
      if (creation) {
        const confirmationReply = creation.exitoso
          ? creation.mensajeConfirmacion ||
            `Tu pedido ${creation.orderNumber} fue registrado correctamente.`
          : `No pude registrar el pedido: ${
              creation.error ||
              "intenta nuevamente o solicita ayuda a un operador."
            }`;

        const safeReply = sanitizeAssistantReply(confirmationReply, {
          allowLong: true,
        });

        await sock.sendMessage(jid, { text: safeReply });
        await prisma.message.create({
          data: {
            conversationId: conversation.id,
            sender: "ASSISTANT",
            content: safeReply,
            toolCallsJson: JSON.stringify([
              {
                tool: "registrar_pedido",
                args: { quoteId: "confirmacion-canal" },
                result: creation,
              },
            ]),
          },
        });
        await prisma.conversation.update({
          where: { id: conversation.id },
          data: { lastMessageAt: new Date() },
        });
        return;
      }
    }

    try {
      await sock.sendPresenceUpdate("composing", jid);
    } catch {}

    const [realDataContext, memoryContext, loyaltyContext, locationContext] = await Promise.all([
      getRealDataContextPrompt(),
      buildCustomerMemoryPrompt(customer.id),
      buildCustomerLoyaltyPrompt(customer.id),
      buildCustomerLocationPrompt(customer.id),
    ]);
    const systemPrompt = buildSystemPrompt(
      assistantConfig,
      [realDataContext, memoryContext, loyaltyContext, locationContext]
        .filter(Boolean)
        .join("\n\n")
    );

    const recentMessages = await prisma.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: "desc" },
      take: 6,
    });

    const orderedMessages = recentMessages.reverse();
    const chatHistory = orderedMessages.map((m, idx) => {
      const isRecentTurn = idx >= orderedMessages.length - 2;
      const rawContent = m.content || "";
      const content =
        !isRecentTurn && rawContent.length > 260
          ? `${rawContent.slice(0, 260)}…`
          : rawContent;
      return {
        role:
          m.sender === "CUSTOMER"
            ? ("user" as const)
            : m.sender === "ASSISTANT"
            ? ("assistant" as const)
            : ("user" as const),
        content,
      };
    });

    const aiResponse = await runAgentChat({
      messages: [{ role: "system", content: systemPrompt }, ...chatHistory],
      config: assistantConfig,
      toolContext: {
        customerId: customer.id,
        conversationId: conversation.id,
        confirmationVerified: false,
        source: "WHATSAPP",
      },
      maxToolRounds: 2,
    });

    const rawReply =
      aiResponse.content?.trim() ||
      "¿En qué te ayudo? Escribe *menú* para ver las opciones.";

    // Respuesta breve, con emojis y sin líneas repetidas. Los resúmenes de
    // pedido se conservan completos; las conversaciones normales se recortan.
    const reply = ensureEmoji(
      sanitizeAssistantReply(rawReply) ||
        buildQuickMenu(assistantConfig.quickReplies)
    );

    // Botones de opciones de la IA (`mostrar_opciones`): 2 o 3 alternativas
    // táctiles. Nunca reemplaza al resumen oficial del pedido.
    const hasOfficialOrderCall = Boolean(
      aiResponse.toolCalls?.some(
        (call) =>
          call.tool === "preparar_resumen_pedido" ||
          call.tool === "registrar_pedido"
      )
    );
    const optionsCall = hasOfficialOrderCall
      ? undefined
      : aiResponse.toolCalls?.find(
          (call) =>
            call.tool === "mostrar_opciones" &&
            call.result?.ok === true &&
            Array.isArray(call.result.opciones) &&
            call.result.opciones.length >= 2
        );
    const optionsResult = optionsCall?.result;
    const normalizedOptions: PendingOption[] = Array.isArray(
      optionsResult?.opciones
    )
      ? optionsResult.opciones
          .map((option: any, index: number) => ({
            id: String(option?.id || `opt_${index}`),
            titulo: String(option?.titulo || "").trim(),
            mensaje: String(option?.mensaje || "").trim(),
          }))
          .filter((option: PendingOption) => option.titulo && option.mensaje)
          .slice(0, 3)
      : [];
    const optionButtons: OutgoingButton[] = normalizedOptions.map(
      (option) => ({ id: option.id, title: option.titulo })
    );
    const optionsBody = optionsResult?.texto?.trim()
      ? ensureEmoji(sanitizeAssistantReply(String(optionsResult.texto)) || reply)
      : reply;
    const finalReply =
      normalizedOptions.length >= 2 ? optionsBody : reply;

    if (normalizedOptions.length >= 2) {
      const numberedFallback = buildNumberedButtonsText(
        optionsBody,
        optionButtons
      );
      const buttonsId = await trySendNativeButtons(
        sock,
        jid,
        optionsBody,
        optionButtons
      );
      if (buttonsId) {
        scheduleButtonFallback(sock, buttonsId, jid, numberedFallback);
      } else {
        const pollSent = await sendMenuPoll(
          sock,
          jid,
          phone,
          optionButtons,
          optionsBody
        );
        if (!pollSent) {
          await sock.sendMessage(jid, { text: numberedFallback });
          lastOutboundAt = new Date().toISOString();
        }
      }
      rememberPendingOptions(phone, jid, optionsBody, normalizedOptions);
    } else {
      await sock.sendMessage(jid, { text: reply });
    }

    // Si la IA ejecutó 'mostrar_catalogo_visual', enviar las fotos y precios
    // reales al chat (y guardarlas en el CRM).
    const visualCatalogCall = aiResponse.toolCalls?.find(
      (call) => call.tool === "mostrar_catalogo_visual"
    );
    if (visualCatalogCall?.result?.menu) {
      const catalogItems = (visualCatalogCall.result.menu as any[]).map((item) => ({
        id: item.id,
        nombre: item.nombre,
        precio: item.precio,
        descripcion: item.descripcion,
        comercio: visualCatalogCall.result.comercio,
        fotoUrl: item.fotoUrl,
      }));
      const photosSent = await sendVisualCatalogItems(
        sock,
        jid,
        catalogItems,
        conversation.id
      );
      if (photosSent === 0) {
        await sendCatalogCardToChat(
          sock,
          jid,
          conversation.id,
          catalogItems,
          "tool/catalogo-visual"
        );
      }
    }

    // Mapa real de WhatsApp (negocio, plaza o comercio).
    const locationCall = aiResponse.toolCalls?.find(
      (call) => call.tool === "enviar_ubicacion"
    );
    if (locationCall?.result?.enviarUbicacion && locationCall.result.ubicacion) {
      await sendLocationToChat(
        sock,
        jid,
        conversation.id,
        locationCall.result.ubicacion
      );
    }

    // Foto del QR personal de fidelidad (también cuando se acaba de registrar
    // el nombre o alias de la tarjeta).
    const loyaltyQrCall = aiResponse.toolCalls?.find(
      (call) =>
        (call.tool === "enviar_qr_fidelidad" ||
          call.tool === "registrar_nombre_fidelidad") &&
        call.result?.enviarQrFidelidad
    );
    if (loyaltyQrCall?.result?.enviarQrFidelidad) {
      await sendLoyaltyQrToChat(
        sock,
        jid,
        conversation.id,
        loyaltyQrCall.result
      );
    }

    // Foto del QR de pago configurado (QR Simple, Tigo Money, Yape, etc.).
    const paymentQrCall = aiResponse.toolCalls?.find(
      (call) => call.tool === "enviar_qr_pago"
    );
    if (paymentQrCall?.result?.enviarQrPago && paymentQrCall.result.url) {
      const methodName =
        paymentQrCall.result?.metodo?.nombre || "QR de pago";
      await sendImageToChat(
        sock,
        jid,
        conversation.id,
        paymentQrCall.result.url,
        `📱 *${methodName}*\nEscanea el QR y envía tu comprobante.`,
        "tool/pago-qr"
      );
    }

    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        sender: "ASSISTANT",
        content: finalReply,
        toolCallsJson: aiResponse.toolCalls?.length
          ? JSON.stringify(aiResponse.toolCalls)
          : null,
        providerModel: `${aiResponse.provider}/${aiResponse.model}`,
        tokensUsed: aiResponse.tokensUsed || null,
        latencyMs: aiResponse.latencyMs || null,
      },
    });

    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date() },
    });

    if (aiResponse.operatorHandoff) {
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { status: "HUMAN_TAKEOVER" },
      });
      await prisma.handoffHistory.create({
        data: {
          conversationId: conversation.id,
          reason: "Solicitud de atención humana o reclamo detectado por el asistente.",
          action: "TAKEOVER",
        },
      });
    }
  } catch (error: any) {
    console.error("[Worker] Error procesando mensaje:", error);
    try {
      await sock.sendMessage(jid, {
        text:
          "Ups, no pude procesar tu mensaje. Escribe *menú* para ver las opciones " +
          "o intenta de nuevo en unos segundos.",
      });
    } catch {}
  }
}

/**
 * Barrido de seguridad: si el worker se reinició o un chat quedó en atención
 * humana con un mensaje del cliente sin responder, TropiBot retoma la atención
 * después de AI_AUTO_RESUME_SECONDS. Solo actúa sobre mensajes recientes para
 * no responder conversaciones viejas.
 */
async function resumeAbandonedTakeovers() {
  if (!activeSock) return;

  // Si el asistente está apagado desde Ajustes, no se reanuda nada.
  const business = await prisma.businessProfile.findFirst({
    select: { assistantEnabled: true },
  });
  if (business && !business.assistantEnabled) return;

  const cutoff = new Date(Date.now() - AI_AUTO_RESUME_SECONDS * 1000);
  const floor = new Date(Date.now() - 5 * 60 * 1000);

  const candidates = await prisma.conversation.findMany({
    where: {
      status: "HUMAN_TAKEOVER",
      lastMessageAt: { lt: cutoff, gt: floor },
    },
    orderBy: { lastMessageAt: "asc" },
    take: 10,
    include: { customer: true },
  });

  for (const conversation of candidates) {
    const customer = conversation.customer;
    if (!customer) continue;
    if (autoResumeInFlight.has(conversation.id)) continue;

    const lastMessage = await prisma.message.findFirst({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: "desc" },
    });
    if (!lastMessage || lastMessage.sender !== "CUSTOMER") continue;
    if (!lastMessage.content || lastMessage.content.length > 800) continue;
    // Solo si el mensaje ya superó la ventana de auto-reanudación.
    if (
      Date.now() - lastMessage.createdAt.getTime() <
      AI_AUTO_RESUME_SECONDS * 1000
    ) {
      continue;
    }

    const operatorReply = await prisma.message.findFirst({
      where: {
        conversationId: conversation.id,
        sender: "OPERATOR",
        createdAt: { gte: lastMessage.createdAt },
      },
      select: { id: true },
    });
    if (operatorReply) continue;
    if (!registerAutoResume(conversation.id)) continue;

    autoResumeInFlight.add(conversation.id);
    try {
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { status: "AI_ACTIVE" },
      });
      await prisma.handoffHistory
        .create({
          data: {
            conversationId: conversation.id,
            reason: `Sin respuesta del operador en ${AI_AUTO_RESUME_SECONDS} segundos. TropiBot retomó la atención.`,
            action: "AUTO_RESUME",
          },
        })
        .catch(() => {});

      const digits = customer.phone.replace(/\D/g, "");
      if (!digits) continue;
      const targetJid =
        extractJidFromPayload(lastMessage.rawPayload) ||
        buildJidForPhone(customer.phone);
      if (!targetJid) continue;

      await processBatch(
        activeSock,
        targetJid,
        digits,
        [{ kind: "text", text: lastMessage.content, raw: {} }],
        { skipCustomerPersist: true, autoResumed: true }
      ).catch((error) =>
        console.error("[Worker] Error al retomar chat abandonado:", error)
      );
    } finally {
      autoResumeInFlight.delete(conversation.id);
    }
  }
}

/**
 * Recupera mensajes de clientes que quedaron sin respuesta por un corte del
 * worker (reinicio, caída de red o conflicto de sesión). Solo actúa sobre
 * mensajes con más de 90 s para no duplicar una respuesta en curso.
 */
async function resumeUnansweredCustomers() {
  if (!activeSock) return;

  const business = await prisma.businessProfile.findFirst({
    select: { assistantEnabled: true },
  });
  if (business && !business.assistantEnabled) return;

  const now = Date.now();
  const cutoff = new Date(now - 90_000);
  const floor = new Date(now - 15 * 60_000);

  const candidates = await prisma.conversation.findMany({
    where: {
      status: { not: "HUMAN_TAKEOVER" },
      lastMessageAt: { lt: cutoff, gt: floor },
    },
    orderBy: { lastMessageAt: "asc" },
    take: 10,
    include: { customer: true },
  });

  for (const conversation of candidates) {
    const customer = conversation.customer;
    if (!customer) continue;
    if (autoResumeInFlight.has(conversation.id)) continue;

    const lastMessage = await prisma.message.findFirst({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: "desc" },
    });
    if (!lastMessage || lastMessage.sender !== "CUSTOMER") continue;
    if (!lastMessage.content || lastMessage.content.length > 800) continue;
    // Solo mensajes con más de 90 s: evita duplicar una respuesta en curso.
    if (Date.now() - lastMessage.createdAt.getTime() < 90_000) continue;

    const reply = await prisma.message.findFirst({
      where: {
        conversationId: conversation.id,
        sender: { in: ["ASSISTANT", "OPERATOR"] },
        createdAt: { gte: lastMessage.createdAt },
      },
      select: { id: true },
    });
    if (reply) continue;

    const digits = customer.phone.replace(/\D/g, "");
    if (!digits) continue;
    const targetJid =
      extractJidFromPayload(lastMessage.rawPayload) ||
      buildJidForPhone(customer.phone);
    if (!targetJid) continue;

    autoResumeInFlight.add(conversation.id);
    try {
      await processBatch(
        activeSock,
        targetJid,
        digits,
        [{ kind: "text", text: lastMessage.content, raw: {} }],
        { skipCustomerPersist: true, autoResumed: true }
      );
    } catch (error: any) {
      console.error(
        "[Worker] No se pudo responder un mensaje pendiente:",
        error?.message || error
      );
    } finally {
      autoResumeInFlight.delete(conversation.id);
    }
  }
}

function parseRawPayload(raw: string | null): Record<string, any> {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Cola de salida del CRM.
 *
 * El panel guarda el mensaje del operador en la base de datos aunque no pueda
 * alcanzar al worker (por ejemplo, si el worker corre en una PC sin URL
 * pública). Este barrido lo envía por WhatsApp y actualiza el estado.
 */
async function flushOperatorOutbox() {
  if (!activeSock) return;

  const since = new Date(Date.now() - 10 * 60 * 1000);
  const readyBefore = new Date(Date.now() - 4_000);

  const candidates = await prisma.message.findMany({
    where: {
      sender: { in: ["OPERATOR", "ASSISTANT"] },
      createdAt: { gte: since, lte: readyBefore },
      OR: [
        { rawPayload: { contains: '"deliveryStatus":"FAILED"' } },
        { rawPayload: { contains: '"deliveryStatus":"PENDING_WORKER"' } },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: 25,
    include: { conversation: { include: { customer: true } } },
  });

  for (const msg of candidates) {
    const payload = parseRawPayload(msg.rawPayload);
    const status = payload.deliveryStatus;
    if (status !== "FAILED" && status !== "PENDING_WORKER") continue;

    const attempts = Number(payload.attempts || 0);
    if (attempts >= 5) continue;

    const phone = msg.conversation.customer?.phone || "";
    const digits = phone.replace(/\D/g, "");
    if (!digits) continue;

    const lastInbound = await prisma.message.findFirst({
      where: { conversationId: msg.conversationId, sender: "CUSTOMER" },
      orderBy: { createdAt: "desc" },
      select: { rawPayload: true },
    });
    const targetJid =
      extractJidFromPayload(lastInbound?.rawPayload || null) ||
      buildJidForPhone(phone);
    if (!targetJid) continue;

    // Reclamo atómico para que dos instancias no envíen el mismo mensaje.
    const claim = await prisma.message.updateMany({
      where: { id: msg.id, rawPayload: msg.rawPayload },
      data: {
        rawPayload: JSON.stringify({
          ...payload,
          deliveryStatus: "SENDING",
          attempts: attempts + 1,
          claimedAt: new Date().toISOString(),
        }),
      },
    });
    if (claim.count === 0) continue;

    try {
      const sent = await activeSock.sendMessage(targetJid, {
        text: msg.content,
      });
      await prisma.message.update({
        where: { id: msg.id },
        data: {
          rawPayload: JSON.stringify({
            ...payload,
            deliveryStatus: "SENT",
            wamid: sent?.key?.id || null,
            sentAt: new Date().toISOString(),
            source: "worker-outbox",
            attempts: attempts + 1,
          }),
        },
      });
      await prisma.conversation.update({
        where: { id: msg.conversationId },
        data: { lastMessageAt: new Date() },
      });
    } catch (error: any) {
      console.error(
        "[Worker] No se pudo enviar el mensaje del CRM:",
        error?.message || error
      );
      await prisma.message.update({
        where: { id: msg.id },
        data: {
          rawPayload: JSON.stringify({
            ...payload,
            deliveryStatus: "FAILED",
            error: error?.message || String(error),
            attempts: attempts + 1,
            retriedAt: new Date().toISOString(),
          }),
        },
      });
    }
  }
}

async function heartbeatChannel() {
  if (!activeSock) return;
  try {
    await prisma.channel.updateMany({
      where: { type: "whatsapp" },
      data: { status: "connected" },
    });
  } catch {}
}

function startBackgroundJobs() {
  if (backgroundJobsStarted) return;
  backgroundJobsStarted = true;

  // Reanudación automática de chats en atención humana.
  setInterval(() => {
    resumeAbandonedTakeovers().catch(() => {});
  }, 5_000);

  // Mensajes de clientes que quedaron sin respuesta por un corte.
  setInterval(() => {
    resumeUnansweredCustomers().catch(() => {});
  }, 10_000);

  // Cola de salida: mensajes del CRM guardados en la base de datos.
  setInterval(() => {
    flushOperatorOutbox().catch(() => {});
  }, 3_000);

  // Latido para que el CRM sepa que el worker sigue vivo aunque no tenga URL
  // pública (por ejemplo, cuando corre en una PC local).
  setInterval(() => {
    heartbeatChannel().catch(() => {});
  }, 30_000);
  heartbeatChannel().catch(() => {});

  // Vigilante de conexión: si el socket se cayó, reintentar sin esperar.
  setInterval(() => {
    if (!activeSock && !connectInProgress) {
      console.warn("[Worker] Socket de WhatsApp caído. Reintentando conexión...");
      scheduleReconnect(1_000);
    }
  }, 30_000);

  // Recordatorios de citas y resumen diario.
  setInterval(async () => {
    try {
      const now = new Date();
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const startOfTomorrow = new Date(tomorrow.setHours(0, 0, 0, 0));
      const endOfTomorrow = new Date(tomorrow.setHours(23, 59, 59, 999));

      const appointmentsToRemind = await prisma.appointment.findMany({
        where: {
          startTime: { gte: startOfTomorrow, lte: endOfTomorrow },
          reminderSent: false,
          status: "confirmed",
        },
        include: { customer: true },
      });

      for (const appt of appointmentsToRemind) {
        console.log(
          `⏰ [Recordatorio] ${appt.customer.name || appt.customer.phone} - ${appt.serviceName}`
        );
        await prisma.appointment.update({
          where: { id: appt.id },
          data: { reminderSent: true },
        });
        await prisma.activityLog.create({
          data: {
            action: "Recordatorio programado",
            provider: "whatsapp",
            channel: "whatsapp",
            status: "success",
            detailsJson: JSON.stringify({
              cliente: appt.customer.name,
              servicio: appt.serviceName,
              fecha: appt.startTime,
            }),
          },
        });
      }

      if (now.getHours() === 20 && now.getMinutes() === 30) {
        await prisma.activityLog.create({
          data: {
            action: "Resumen diario",
            provider: "system",
            channel: "system",
            status: "success",
            detailsJson: JSON.stringify({
              fecha: now.toLocaleDateString("es-BO"),
              resumen: "Conversaciones y citas registradas en TropiGO.",
            }),
          },
        });
      }
    } catch {
      // Errores transitorios del scheduler no deben tumbar el worker.
    }
  }, 60_000);

  // Comandos enviados desde el panel web.
  setInterval(async () => {
    try {
      const pending = await prisma.workerCommand.findMany({
        where: { status: "PENDING" },
        take: 5,
        orderBy: { createdAt: "asc" },
      });

      for (const cmd of pending) {
        await prisma.workerCommand.update({
          where: { id: cmd.id },
          data: { status: "PROCESSING" },
        });
        console.log(`⚡ Comando de worker [${cmd.command}] procesado.`);
        await prisma.workerCommand.update({
          where: { id: cmd.id },
          data: { status: "COMPLETED" },
        });
      }
    } catch {}
  }, 2_000);

  setInterval(cleanupProcessedIds, 10 * 60 * 1000);
}

function renderQrPage(qrDataUrl: string): string {
  return `<!DOCTYPE html><html><head><title>Vincular WhatsApp TropiGO</title><meta charset="utf-8"><meta http-equiv="refresh" content="8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;font-family:system-ui,sans-serif;background:#180A2B;color:white;margin:0;padding:20px;box-sizing:border-box;"><div style="background:#240E3E;padding:30px;border-radius:28px;text-align:center;box-shadow:0 20px 40px rgba(0,0,0,0.5);border:1px solid rgba(255,255,255,0.1);max-width:480px;"><h1 style="color:#10B981;margin:0 0 10px 0;font-size:24px;">Vincular TropiBot AI</h1><p style="color:#E2E8F0;font-size:14px;line-height:1.5;margin:0 0 20px 0;">1. Abre WhatsApp en tu celular con el n&uacute;mero <strong>57770679</strong><br>2. Toca los 3 puntitos &gt; <strong>Dispositivos vinculados</strong><br>3. Toca <strong>Vincular un dispositivo</strong> y apunta tu c&aacute;mara aqu&iacute;:</p><img src="${qrDataUrl}" alt="QR de WhatsApp" style="border:10px solid white;border-radius:20px;max-width:320px;width:100%;box-shadow:0 10px 25px rgba(0,0,0,0.4);" /><p style="color:#A7F3D0;font-size:12px;margin:20px 0 0 0;font-weight:bold;">La página se actualiza sola cada 8 segundos</p></div></body></html>`;
}

function startHealthServer() {
  const port = Number(
    process.env.WORKER_PORT ||
      (process.env.NODE_ENV === "production" ? process.env.PORT : 3001) ||
      3001
  );

  const server = http.createServer((req, res) => {
    // Endpoint para enviar mensajes WhatsApp desde la web/CRM vía Baileys
    if (req.method === "POST" && (req.url === "/send-message" || req.url === "/api/send")) {
      // Render puede guardar un salto de línea o espacio al final cuando se
      // pega la variable; se ignora para que Vercel y el worker coincidan.
      const workerSecret = process.env.WORKER_SECRET?.trim();
      // En produccion el secreto es obligatorio: evita que cualquiera con la
      // URL publica del worker pueda enviar WhatsApps desde el numero del negocio.
      const secretRequired = Boolean(workerSecret) || process.env.NODE_ENV === "production";
      if (secretRequired && (!workerSecret || req.headers["x-worker-secret"] !== workerSecret)) {
        res.writeHead(401, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ success: false, error: "No autorizado." }));
        return;
      }

      let body = "";
      req.on("data", (chunk: any) => {
        body += chunk;
      });
      req.on("end", async () => {
        try {
          const parsed = JSON.parse(body || "{}");
          const { phone, text, buttons } = parsed;
          if (!activeSock) {
            res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
            res.end(
              JSON.stringify({
                success: false,
                error: "WhatsApp Baileys no conectado en este momento.",
              })
            );
            return;
          }
          const jid = await resolveOutboundJid(activeSock, phone);
          if (!jid) {
            res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ success: false, error: "Teléfono inválido." }));
            return;
          }
          let sent: any;
          if (buttons && Array.isArray(buttons) && buttons.length > 0) {
            await sendButtonsOrText(
              activeSock,
              jid,
              text || "",
              buttons.map((btn: any, index: number) => ({
                id: String(btn?.id || `option_${index}`),
                title: String(btn?.title || btn?.text || `Opción ${index + 1}`),
              }))
            );
            sent = { key: { id: "baileys_sent" } };
          } else {
            sent = await activeSock.sendMessage(jid, { text: text || "" });
          }
          lastOutboundAt = new Date().toISOString();
          res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
          res.end(
            JSON.stringify({
              success: true,
              id: sent?.key?.id || "baileys_sent",
            })
          );
        } catch (e: any) {
          res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ success: false, error: e.message }));
        }
      });
      return;
    }

    if (req.url === "/qr" || req.url === "/qr/" || req.url?.startsWith("/qr?")) {
      // El QR permite vincular un WhatsApp a este worker. No debe quedar
      // público: en producción exige el mismo secreto que /send-message.
      const workerSecret = process.env.WORKER_SECRET?.trim();
      if (workerSecret || process.env.NODE_ENV === "production") {
        let provided: string | null = null;
        try {
          provided = new URL(req.url, "http://localhost").searchParams.get("key");
        } catch {}
        if (!workerSecret || provided !== workerSecret) {
          res.writeHead(401, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("No autorizado. Abre el QR desde el CRM (Canales).");
          return;
        }
      }

      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      if (currentQrDataUrl) {
        res.end(renderQrPage(currentQrDataUrl));
      } else {
        res.end(
          `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="5"><title>QR TropiGO</title></head><body style="font-family:system-ui,sans-serif;background:#180A2B;color:white;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;text-align:center"><div><h1>Sin QR por ahora</h1><p>WhatsApp está conectado o el worker está reconectando.</p><p>Estado: ${activeSock ? "conectado" : "desconectado"}</p><p>Esta página se actualiza sola.</p></div></body></html>`
        );
      }
      return;
    }

    if (req.url === "/health" || req.url === "/" || req.url === "/healthz") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          status: "ok",
          service: "tropigo-whatsapp-worker",
          version: "2026-12-options-version",
          commit: process.env.RENDER_GIT_COMMIT?.slice(0, 7) || null,
          baileysConnected: Boolean(activeSock),
          socketState: activeSock?.ws?.readyState ?? null,
          connectedPhone: activeSock?.user?.id?.split(":")[0]?.split("@")[0] || null,
          reconnectAttempts,
          lastDisconnectCode,
          lastConnectionNote,
          queuedChats: Object.keys(messageBuffer).length,
          pendingButtonFallbacks: pendingButtonFallbacks.size,
          pendingOptions: pendingOptionsRegistry.size,
          hasQr: Boolean(currentQrDataUrl),
          qrGeneratedAt: currentQrAt,
          lastInboundAt,
          lastOutboundAt,
          lastAckAt,
          lastButtonFormat,
          autoResumeSeconds: AI_AUTO_RESUME_SECONDS,
          uptimeSeconds: Math.round(process.uptime()),
          timestamp: new Date().toISOString(),
        })
      );
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  });

  server.on("error", (error: any) => {
    console.error(`[Worker] No se pudo abrir el health server en :${port}:`, error.message);
  });

  server.listen(port, () => {
    console.log(`[Worker] Health server escuchando en :${port}`);
  });

  return server;
}

async function connectBaileys() {
  if (connectInProgress) {
    console.warn("[Worker] Ya hay una conexión de WhatsApp en curso; se omite el reintento.");
    return;
  }
  connectInProgress = true;

  const baileys: any = await import("@whiskeysockets/baileys");
  baileysLib = baileys;
  const makeWASocket = baileys.default || baileys.makeWASocket;
  const { useMultiFileAuthState, DisconnectReason } = baileys;

  if (!fs.existsSync(sessionDir)) {
    fs.mkdirSync(sessionDir, { recursive: true });
  }

  await restoreBaileysSession();

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);

  // WhatsApp rechaza (código 405) las conexiones que usan una versión de
  // WhatsApp Web vieja. Se consulta la versión más reciente y, si falla la
  // consulta, Baileys usa la que trae por defecto.
  let waVersion: [number, number, number] | undefined;
  try {
    let latest: any = null;
    if (typeof baileys.fetchLatestWaWebVersion === "function") {
      latest = await baileys.fetchLatestWaWebVersion({ timeout: 12_000 });
    }
    if ((!latest || !latest.isLatest) && typeof baileys.fetchLatestBaileysVersion === "function") {
      const alt = await baileys.fetchLatestBaileysVersion({ timeout: 12_000 });
      if (Array.isArray(alt?.version)) latest = alt;
    }
    if (Array.isArray(latest?.version) && latest.version.length === 3) {
      waVersion = latest.version as [number, number, number];
      console.log(
        `[Worker] Versión de WhatsApp Web: ${waVersion.join(".")} (latest=${latest.isLatest})`
      );
    }
  } catch (error: any) {
    console.warn(
      "[Worker] No se pudo consultar la última versión de WhatsApp Web:",
      error?.message || error
    );
  }

  const browser: [string, string, string] =
    (typeof baileys.Browsers?.ubuntu === "function" &&
      baileys.Browsers.ubuntu("Chrome")) ||
    ["TropiGO AI", "Chrome", "1.0.0"];

  const sock = makeWASocket({
    auth: state,
    version: waVersion,
    printQRInTerminal: false,
    logger: pino({ level: "silent" }) as any,
    browser,
    markOnlineOnConnect: true,
    syncFullHistory: false,
    getMessage: async (key: any) => {
      return { conversation: "TropiGO AI" };
    },
  });

  sock.ev.on("creds.update", async () => {
    await saveCreds();
    scheduleSessionPersist();
  });

  sock.ev.on("connection.update", async (update: any) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log("📲 Nuevo código QR de WhatsApp. Escanéalo desde el panel CRM o /qr.");
      lastConnectionNote = "waiting_qr";
      try {
        const qrDataUrl = await QRCode.toDataURL(qr, { width: 420, margin: 2 });
        currentQrDataUrl = qrDataUrl;
        currentQrAt = new Date().toISOString();
        await prisma.channel.upsert({
          where: { type: "whatsapp" },
          update: { qrCode: qrDataUrl, status: "scanning_qr" },
          create: { type: "whatsapp", qrCode: qrDataUrl, status: "scanning_qr" },
        });

        const page = renderQrPage(qrDataUrl);
        try {
          fs.writeFileSync(
            "C:\\Users\\CARRASCO\\Desktop\\ESCANEAR-WHATSAPP-TROPIGO.html",
            page,
            "utf8"
          );
        } catch {}
        try {
          const publicDir = path.join(process.cwd(), "public");
          if (fs.existsSync(publicDir)) {
            fs.writeFileSync(
              path.join(publicDir, "escanear-whatsapp.html"),
              page,
              "utf8"
            );
          }
        } catch {}
      } catch (error) {
        console.error("[Worker] No se pudo guardar el QR en la base de datos:", error);
      }
    }

    if (connection === "open") {
      connectInProgress = false;
      activeSock = sock;
      reconnectAttempts = 0;
      lastDisconnectCode = null;
      lastConnectionNote = "open";
      currentQrDataUrl = null;
      currentQrAt = null;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      const rawId = sock.user?.id || "";
      const digits = rawId.split(":")[0].split("@")[0].replace(/\D/g, "");
      const phone = digits ? `+${digits}` : null;

      console.log(`✅ WhatsApp conectado${phone ? ` como ${phone}` : ""}.`);
      persistBaileysSession().catch(() => {});
      try {
        await prisma.channel.upsert({
          where: { type: "whatsapp" },
          update: {
            status: "connected",
            qrCode: null,
            phone,
            whatsappLid: sock.user?.lid || null,
          },
          create: {
            type: "whatsapp",
            status: "connected",
            phone,
            whatsappLid: sock.user?.lid || null,
          },
        });
      } catch (error) {
        console.error("[Worker] No se pudo actualizar el canal conectado:", error);
      }
    }

    if (connection === "close") {
      connectInProgress = false;
      activeSock = null;
      currentQrDataUrl = null;
      currentQrAt = null;
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      lastDisconnectCode = statusCode ?? null;
      // 401/403/405 significan que la sesión ya no sirve (cerrada desde el
      // teléfono o inválida). Hay que borrarla y generar un QR nuevo.
      const fatalSessionCodes = new Set([401, 403, 405]);
      const loggedOut =
        statusCode === DisconnectReason.loggedOut ||
        fatalSessionCodes.has(Number(statusCode));
      const shouldReconnect = !loggedOut;

      lastConnectionNote = loggedOut
        ? "session_cleared_waiting_qr"
        : "reconnecting";
      console.warn(
        `[Worker] Conexión cerrada (código ${statusCode ?? "desconocido"}). Reconectar: ${shouldReconnect}`
      );

      try {
        await prisma.channel.upsert({
          where: { type: "whatsapp" },
          update: { status: loggedOut ? "logged_out" : "disconnected", qrCode: null },
          create: {
            type: "whatsapp",
            status: loggedOut ? "logged_out" : "disconnected",
          },
        });
      } catch {}

      if (loggedOut) {
        // Las credenciales ya no sirven. Se eliminan en disco y en Supabase
        // para que la reconexión genere un QR nuevo y se pueda volver a
        // vincular sin reiniciar el servicio a mano.
        try {
          fs.rmSync(sessionDir, { recursive: true, force: true });
        } catch {}
        await clearPersistedBaileysSession();
        console.error(
          "[Worker] Sesión de WhatsApp cerrada desde el teléfono. Se generará un QR nuevo."
        );
        const backoff = Math.min(60_000, 6_000 * Math.max(1, reconnectAttempts));
        scheduleReconnect(backoff);
        return;
      }

      if (shouldReconnect) {
        // Si la conexión se cierra varias veces sin llegar a abrir, la sesión
        // guardada probablemente está corrupta. Se borra para que la próxima
        // conexión genere un QR nuevo en lugar de quedarse en bucle.
        if (reconnectAttempts >= 4) {
          console.warn(
            "[Worker] Varios cierres sin conectar. Se regenerará la sesión para pedir un QR nuevo."
          );
          lastConnectionNote = "session_reset_after_retries";
          try {
            fs.rmSync(sessionDir, { recursive: true, force: true });
          } catch {}
          await clearPersistedBaileysSession();
          reconnectAttempts = 0;
        }
        scheduleReconnect(5_000);
      }
    }
  });

  watchMessageAcks(sock);

  sock.ev.on("messages.upsert", async ({ messages, type }: any) => {
    if (type !== "notify" && type !== "append") return;

    for (const message of messages) {
      if (!message?.message || message.key?.fromMe) continue;
      lastInboundAt = new Date().toISOString();

      const remoteJid = message.key?.remoteJid || "";
      const altJid = message.key?.remoteJidAlt || "";
      // Si WhatsApp entrega un LID, se prefiere el JID real del teléfono para
      // que la respuesta llegue al chat correcto.
      const jid = altJid.endsWith("@s.whatsapp.net") ? altJid : remoteJid;
      if (!jid || jid.includes("@g.us") || jid === "status@broadcast") continue;

      if (isDuplicate(message.key?.id || "")) continue;

      // Evita reprocesar mensajes históricos después de un reinicio del worker.
      if (message.key?.id) {
        const alreadyStored = await prisma.message.findFirst({
          where: { rawPayload: { contains: message.key.id } },
          select: { id: true },
        });
        if (alreadyStored) continue;
      }

      // Baileys 6.7 no procesa los votos de encuesta: los desciframos aquí y
      // los convertimos en la opción elegida del menú. El adaptador devuelve
      // tipo "other" para estos mensajes, por eso se detectan antes de parsear.
      if (message.message?.pollUpdateMessage) {
        const pollSelection = await resolvePollMenuSelection(message);
        if (pollSelection) {
          const phone = pollSelection.phone || extractSenderPhone(message);
          // Primero se comprueba si el voto corresponde a opciones enviadas
          // por la IA con `mostrar_opciones`.
          const pendingOption = resolvePendingOption(phone, pollSelection.text);
          const cfg = await getAssistantConfig();
          const active = (cfg.quickReplies || [])
            .filter((q) => q && q.enabled !== false && q.label?.trim())
            .slice(0, 3);
          const index = pollSelection.text
            ? active.findIndex(
                (q) => normalizeIntentText(q.label) === normalizeIntentText(pollSelection.text)
              )
            : -1;
          const quick = index >= 0 ? active[index] : undefined;
          const canonicalText =
            pendingOption?.mensaje || quick?.message || pollSelection.text;
          const profileName = message.pushName || undefined;

          console.log(
            `🗳️ [WhatsApp Encuesta] De ${phone}: "${pollSelection.text}" → "${canonicalText}"`
          );

          enqueueBatchItem(sock, pollSelection.jid, phone, {
            kind: "text",
            text: canonicalText,
            raw: message,
            profileName: profileName || undefined,
          });
        }
        continue;
      }

      const parsed = BaileysAdapter.parseBaileysMessage(message);
      if (!parsed) continue;

      // Comandos de diagnóstico (se escriben en el chat de WhatsApp).
      const command = (parsed.text || "").trim().toLowerCase();
      if (parsed.type === "text" && /^#?botones$|^#?prueba botones$/.test(command)) {
        const cfg = await getAssistantConfig();
        const active = (cfg.quickReplies || [])
          .filter((q) => q && q.enabled !== false && q.label?.trim())
          .slice(0, 3);
        const demoButtons =
          active.length > 0
            ? active.map((q, index) => ({
                id: `quick_${index}`,
                title: q.label.trim(),
              }))
            : [
                { id: "quick_0", title: "🍕 Pedir comida" },
                { id: "quick_1", title: "🛵 Mototaxi" },
                { id: "quick_2", title: "🎁 Mi tarjeta" },
              ];
        await sendButtonDiagnostics(sock, jid, demoButtons);
        continue;
      }
      if (parsed.type === "text" && /^#?fotos$|^#?prueba fotos$/.test(command)) {
        await sock.sendMessage(jid, { text: "📸 Generando el menú en imagen..." });
        await sendLiveCatalogToWhatsApp(sock, jid);
        continue;
      }

      const phone = extractSenderPhone(message);
      const profileName = message.pushName || undefined;
      // Respuesta a botones de opciones de la IA: traducir id/título/número al
      // mensaje canónico antes de guardar y procesar el turno.
      const pendingOption = parsed.text
        ? resolvePendingOption(phone, parsed.text)
        : null;
      const incomingText = pendingOption?.mensaje || parsed.text || "";
      if (pendingOption) {
        console.log(
          `🔘 [WhatsApp Opciones] De ${phone}: "${parsed.text}" → "${pendingOption.mensaje}"`
        );
      }
      const item: BatchItem = {
        kind: parsed.type,
        text: incomingText,
        raw: parsed.raw || message,
        location: parsed.location,
        profileName: profileName || undefined,
      };

      console.log(
        `📥 [WhatsApp En Vivo] De ${phone} (${profileName || "Sin Nombre"}): ${parsed.type}${incomingText ? ` - "${incomingText}"` : ""}`
      );

      enqueueBatchItem(sock, jid, phone, item);

    }
  });

  return sock;
}

/**
 * Evita arrancar un segundo worker cuando ya hay uno conectado en la nube.
 *
 * Dos clientes con la misma sesión de WhatsApp hacen que WhatsApp cierre uno
 * con el conflicto 440, y los mensajes se reparten entre ambos (respuestas
 * duplicadas o perdidas). Si `WORKER_URL` apunta a un worker remoto conectado,
 * este proceso local se niega a arrancar.
 *
 * Se puede forzar con ALLOW_LOCAL_WORKER=true.
 */
async function remoteWorkerActiveUrl(): Promise<string | null> {
  if (process.env.ALLOW_LOCAL_WORKER === "true") return null;

  // WORKER_URL puede estar vacío en el .env local: en ese caso usamos la URL
  // pública conocida del worker en Render para no arrancar un duplicado.
  const raw = (
    process.env.WORKER_URL ||
    process.env.REMOTE_WORKER_URL ||
    "https://tropigo-whatsapp-worker.onrender.com"
  ).trim();
  if (!raw) return null;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "[::1]"
  ) {
    return null;
  }

  // En Render, RENDER_EXTERNAL_URL es la URL del propio servicio. Si WORKER_URL
  // apunta a uno mismo, no hay que bloquear el arranque.
  const selfUrl = (process.env.RENDER_EXTERNAL_URL || "").trim();
  if (selfUrl) {
    try {
      if (new URL(selfUrl).hostname.toLowerCase() === host) return null;
    } catch {
      // Ignorar URL inválida.
    }
  }

  try {
    const res = await fetch(`${url.origin}/health`, {
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    return data?.baileysConnected === true ? url.origin : null;
  } catch {
    // Si el remoto está dormido o no responde, dejamos arrancar el local.
    return null;
  }
}

async function startWorker() {
  console.log("🚀 [TropiGO Worker] Iniciando asistente de WhatsApp...");

  const remoteUrl = await remoteWorkerActiveUrl();
  if (remoteUrl) {
    console.warn(
      "[Worker] Ya hay un worker conectado en " +
        remoteUrl +
        ".\n" +
        "         No inicio este worker local para evitar el conflicto 440 de WhatsApp.\n" +
        "         El asistente sigue atendiendo desde la nube. Si de verdad quieres usar\n" +
        "         el de esta PC, suspende el servicio en Render o define ALLOW_LOCAL_WORKER=true."
    );
    process.exit(0);
  }

  startHealthServer();
  startBackgroundJobs();

  const provider = (process.env.WHATSAPP_PROVIDER || "BAILEYS_QR").toUpperCase();

  if (provider !== "BAILEYS_QR") {
    console.log(
      `[Worker] WHATSAPP_PROVIDER=${provider}. El worker queda activo en modo salud, pero no conecta Baileys.`
    );
    return;
  }

  await connectBaileys();
}

process.on("SIGINT", async () => {
  console.log("[Worker] Cerrando por SIGINT...");
  await prisma.$disconnect().catch(() => {});
  process.exit(0);
});

process.on("SIGTERM", async () => {
  console.log("[Worker] Cerrando por SIGTERM...");
  await prisma.$disconnect().catch(() => {});
  process.exit(0);
});

// El worker debe sobrevivir a errores aislados para mantenerse 24/7.
process.on("unhandledRejection", (reason) => {
  console.error("[Worker] Promesa rechazada no manejada:", reason);
});

process.on("uncaughtException", (error) => {
  console.error("[Worker] Excepción no capturada:", error);
});

startWorker().catch((error) => {
  connectInProgress = false;
  console.error("[Worker] Error fatal al iniciar. Reintentando en 10s:", error);
  scheduleReconnect(10_000);
});
