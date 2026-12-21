import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getMetaWhatsAppConfig } from "@/lib/whatsapp/meta-manager";
import { MetaCloudApiAdapter } from "@/lib/whatsapp/meta-cloud-adapter";
import { runAgentChat } from "@/lib/ai/agent";
import { analyzeImage, transcribeAudio, analyzePaymentReceipt, ReceiptAnalysis } from "@/lib/ai/multimodal";
import { getAssistantConfig, buildSystemPrompt } from "@/lib/ai/config-manager";
import { getRealDataContextPrompt } from "@/lib/ai/tools";
import { sanitizeAssistantReply, ensureEmoji } from "@/lib/ai/response-format";
import { prisma } from "@/lib/prisma";
import { IncomingWhatsAppMessage, IncomingWhatsAppStatus } from "@/lib/whatsapp/types";
import { confirmAndCreateOrder } from "@/lib/orders/order-service";
import { isSafeExplicitConfirmation } from "@/lib/orders/confirmation";
import { buildCustomerMemoryPrompt } from "@/lib/memory/customer-memory";
import { ensureConversationSession } from "@/lib/memory/conversation-summary";
import { buildCustomerLocationPrompt } from "@/lib/geo/delivery-center";
import { reverseGeocode } from "@/lib/geo/reverse-geocode";
import { decodeLoyaltyQrFromImage } from "@/lib/loyalty/qr-decode";
import {
  buildReceiptPromptBlock,
  registerReceiptPayment,
} from "@/lib/payments/receipt-service";
import {
  buildLoyaltyCardPrompt,
  buildCustomerLoyaltyPrompt,
} from "@/lib/loyalty/prompt";
import { extractLoyaltyCode } from "@/lib/loyalty/code";
import { checkOperatingHours } from "@/lib/schedule/operating-hours";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Meta Cloud API solo acepta URLs https públicas para enviar imágenes.
 * Convierte rutas internas (p. ej. /api/public/product-image/ID) a absolutas.
 */
function toAbsoluteImageUrl(url?: string | null): string | null {
  const value = String(url || "").trim();
  if (!value || value.startsWith("data:")) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/")) {
    const base = (process.env.APP_URL || "https://tropigo-ai.vercel.app").replace(
      /\/+$/,
      ""
    );
    return `${base}${value}`;
  }
  return null;
}

// ============================================================================
// CACHÉ DE IDEMPOTENCIA EN MEMORIA (TTL 15 MINUTOS)
// Evita el doble procesamiento ante reintentos automáticos del Webhook de Meta
// ============================================================================
const recentWamids = new Map<string, { timestamp: number; state: "PROCESSING" | "COMPLETED" }>();

function cleanupWamidCache() {
  const now = Date.now();
  const maxAge = 15 * 60 * 1000; // 15 minutos
  for (const [wamid, record] of recentWamids.entries()) {
    if (now - record.timestamp > maxAge) {
      recentWamids.delete(wamid);
    }
  }
}

/**
 * Convierte un mensaje entrante de Meta en texto útil para el asistente.
 * - Imágenes: se descargan y se analizan con Gemini Vision.
 * - Notas de voz: se descargan y se transcriben con Gemini Audio.
 * - Ubicaciones: se conservan las coordenadas GPS.
 * Si el medio no se puede procesar, se devuelve una instrucción clara para
 * que el asistente pida al cliente que repita o escriba el mensaje.
 */
async function resolveIncomingText(
  msg: IncomingWhatsAppMessage,
  adapter: MetaCloudApiAdapter | null
): Promise<{
  text: string;
  mediaType: string;
  mediaId?: string;
  mediaError?: string;
  locationLabel?: string | null;
  receiptAnalysis?: ReceiptAnalysis | null;
}> {
  let text = (msg.text || "").trim();
  const mediaId = msg.imageMediaId || msg.audioMediaId || msg.documentMediaId;
  let mediaError: string | undefined;
  let locationLabel: string | null = null;
  let receiptAnalysis: ReceiptAnalysis | null = null;

  if (msg.type === "location" && msg.location) {
    locationLabel =
      msg.location.address?.trim() ||
      (await reverseGeocode(msg.location.latitude, msg.location.longitude)) ||
      null;

    return {
      text:
        `[Ubicación GPS compartida por el cliente: Lat ${msg.location.latitude}, ` +
        `Lng ${msg.location.longitude}${
          locationLabel ? ` - ${locationLabel}` : ""
        }]`,
      mediaType: "location",
      locationLabel,
    };
  }

  if (msg.type === "image") {
    const caption = msg.mediaCaption?.trim();
    if (msg.imageMediaId && adapter) {
      try {
        const media = await adapter.downloadMediaWithMetadata(msg.imageMediaId);
        const decodedQr = await decodeLoyaltyQrFromImage(media.buffer);
        const loyaltyBlock = decodedQr
          ? await buildLoyaltyCardPrompt(decodedQr.code)
          : null;
        const analysis = await analyzeImage(media.buffer, media.mimeType, caption);

        // Si el texto detectado sugiere un comprobante de pago, se hace un
        // segundo análisis estructurado (monto, billetera, titular).
        const receiptHints =
          /comprobante|pago|transferencia|tigo|yape|zas|altoke|qr|monto|banco|referencia/i;
        if (
          receiptHints.test(`${caption || ""} ${analysis.text || ""}`)
        ) {
          receiptAnalysis = await analyzePaymentReceipt(
            media.buffer,
            media.mimeType
          );
        }

        if (analysis.text) {
          text = [
            caption
              ? `El cliente envió una foto y escribió: "${caption}".`
              : "El cliente envió una foto.",
            `Contenido detectado en la imagen: ${analysis.text}`,
            loyaltyBlock,
          ]
            .filter(Boolean)
            .join("\n\n");
        } else {
          mediaError = analysis.error;
          text = receiptAnalysis?.isReceipt
            ? caption
              ? `El cliente envió una foto de un comprobante de pago y escribió: "${caption}".`
              : "El cliente envió una foto de un comprobante de pago."
            : [
                caption
                  ? `El cliente envió una foto con el texto "${caption}", pero la imagen no se pudo analizar. Pídele que describa lo que necesita.`
                  : "El cliente envió una foto que no se pudo analizar. Discúlpate y pídele que describa lo que necesita.",
                loyaltyBlock,
              ]
                .filter(Boolean)
                .join("\n\n");
        }
      } catch (error: any) {
        mediaError = error?.message || String(error);
        text = "El cliente envió una foto que no se pudo descargar. Discúlpate y pídele que describa lo que necesita.";
      }
    } else {
      text = caption
        ? `El cliente envió una foto con el texto: "${caption}".`
        : "El cliente envió una foto.";
    }
  } else if (msg.type === "audio") {
    if (msg.audioMediaId && adapter) {
      try {
        const media = await adapter.downloadMediaWithMetadata(msg.audioMediaId);
        const transcription = await transcribeAudio(media.buffer, media.mimeType);

        if (transcription.text) {
          text = `El cliente envió una nota de voz. Transcripción literal: "${transcription.text}".`;
        } else {
          mediaError = transcription.error;
          text =
            "El cliente envió una nota de voz que no se pudo transcribir. " +
            "Discúlpate brevemente y pídele que repita el audio o lo escriba por texto.";
        }
      } catch (error: any) {
        mediaError = error?.message || String(error);
        text =
          "El cliente envió una nota de voz que no se pudo descargar. " +
          "Discúlpate y pídele que repita el audio o lo escriba por texto.";
      }
    } else {
      text =
        "El cliente envió una nota de voz que no se pudo descargar. " +
        "Discúlpate y pídele que repita el audio o lo escriba por texto.";
    }
  } else if (msg.type === "document") {
    text = msg.mediaCaption
      ? `El cliente envió un documento: "${msg.mediaCaption}".`
      : "El cliente envió un documento adjunto.";
  }

  // Si el cliente escribió el código de su tarjeta (TGO-XXXXXXXX), agrega
  // los datos de fidelidad al contexto para que la IA los explique sin
  // necesidad de una segunda consulta.
  const typedLoyaltyCode = extractLoyaltyCode(text);
  if (typedLoyaltyCode && !text.includes("[TARJETA DE FIDELIDAD DETECTADA")) {
    const loyaltyBlock = await buildLoyaltyCardPrompt(typedLoyaltyCode);
    if (loyaltyBlock) {
      text = `${text}\n\n${loyaltyBlock}`;
    }
  }

  if (!text) {
    text = "[Mensaje recibido por WhatsApp]";
  }

  return { text, mediaType: msg.type, mediaId, mediaError, locationLabel, receiptAnalysis };
}

/**
 * Comparación en tiempo constante de dos secretos de longitud arbitraria.
 */
function sameToken(provided: string, expected: string): boolean {
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

const META_OPTIONS_TTL_MS = 30 * 60 * 1000;

/**
 * Traduce la respuesta de un botón `opt_N` de la IA al mensaje canónico de la
 * última llamada a `mostrar_opciones` de la conversación (vigente por 30 min).
 */
async function resolveMetaPendingOption(
  conversationId: string,
  responseId: string
): Promise<string | null> {
  const match = /^(?:opt|option)[_\s-]?(\d+)$/i.exec(responseId.trim());
  if (!match) return null;

  const lastOptionsMessage = await prisma.message.findFirst({
    where: {
      conversationId,
      sender: "ASSISTANT",
      toolCallsJson: { contains: "mostrar_opciones" },
    },
    orderBy: { createdAt: "desc" },
    select: { toolCallsJson: true, createdAt: true },
  });
  if (!lastOptionsMessage?.toolCallsJson) return null;
  if (Date.now() - lastOptionsMessage.createdAt.getTime() > META_OPTIONS_TTL_MS) {
    return null;
  }

  try {
    const calls = JSON.parse(lastOptionsMessage.toolCallsJson);
    if (!Array.isArray(calls)) return null;
    const optionsCall = calls.find((call: any) => call?.tool === "mostrar_opciones");
    const option = optionsCall?.result?.opciones?.[Number(match[1])];
    const mensaje = String(option?.mensaje || "").trim();
    return mensaje || null;
  } catch {
    return null;
  }
}

/**
 * 1. Verificación del Webhook de Meta (Handshake oficial)
 * Meta envía una petición GET con hub.mode, hub.verify_token y hub.challenge
 */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  const config = await getMetaWhatsAppConfig();
  const officialVerifyToken = config.metaWebhookVerifyToken?.trim();

  // Falla cerrado: sin verificador configurado no se acepta ningún handshake.
  if (officialVerifyToken && mode === "subscribe" && token && sameToken(token, officialVerifyToken)) {
    console.log("[Meta Webhook] Verificación de handshake completada con éxito.");
    return new Response(challenge || "", {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  console.warn("[Meta Webhook] Rechazo de handshake: token de verificación no coincide.");
  return new Response("Forbidden: Verify token mismatch", { status: 403 });
}

/**
 * 2. Recepción de Mensajes y Estados de WhatsApp Business Cloud API
 */
export async function POST(req: NextRequest) {
  cleanupWamidCache();

  try {
    const rawBody = await req.text();
    const config = await getMetaWhatsAppConfig();

    // -------------------------------------------------------------
    // VALIDACIÓN DE FIRMA CRIPTOGRÁFICA HMAC-SHA256 (obligatoria)
    // Sin App Secret no se puede autenticar el origen: se rechaza todo.
    // -------------------------------------------------------------
    if (!config.metaAppSecret) {
      console.warn("[Meta Webhook] Rechazo: App Secret de Meta no configurado.");
      return NextResponse.json({ error: "Webhook no configurado" }, { status: 403 });
    }

    const signature = req.headers.get("x-hub-signature-256");
    const isValid = MetaCloudApiAdapter.validateSignature(rawBody, signature, config.metaAppSecret);
    if (!isValid) {
      console.warn("[Meta Webhook] Firma HMAC-SHA256 inválida en webhook entrante.");
      return NextResponse.json({ error: "Invalid cryptographic signature" }, { status: 401 });
    }

    let payload: any = {};
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON format" }, { status: 400 });
    }

    // -------------------------------------------------------------
    // PROCESAMIENTO DE ESTADOS DE MENSAJES (sent, delivered, read, failed)
    // -------------------------------------------------------------
    const statuses: IncomingWhatsAppStatus[] = MetaCloudApiAdapter.parseWebhookStatuses(payload);
    if (statuses.length > 0) {
      for (const st of statuses) {
        await processMessageStatusUpdate(st);
      }
    }

    // -------------------------------------------------------------
    // PROCESAMIENTO DE MENSAJES ENTRANTES (Texto, audio, ubicación, fotos)
    // -------------------------------------------------------------
    const incomingMessages: IncomingWhatsAppMessage[] = MetaCloudApiAdapter.parseWebhookMessages(payload);

    if (incomingMessages.length === 0) {
      return NextResponse.json({
        status: "acknowledged",
        statusesProcessed: statuses.length,
      });
    }

    for (const msg of incomingMessages) {
      // -------------------------------------------------------------
      // 1. CONTROL DE IDEMPOTENCIA (Anti-Duplicados)
      // -------------------------------------------------------------
      if (recentWamids.has(msg.id)) {
        console.log(`[Meta Webhook] Mensaje ${msg.id} ya registrado en caché de idempotencia. Omitiendo duplicado.`);
        continue;
      }

      // Verificación en base de datos si ya fue persistido
      const existingDbMsg = await prisma.message.findFirst({
        where: {
          rawPayload: {
            contains: msg.id,
          },
        },
      });

      if (existingDbMsg) {
        console.log(`[Meta Webhook] Mensaje ${msg.id} ya existe en base de datos. Omitiendo procesamiento duplicado.`);
        recentWamids.set(msg.id, { timestamp: Date.now(), state: "COMPLETED" });
        continue;
      }

      // Marcar en proceso
      recentWamids.set(msg.id, { timestamp: Date.now(), state: "PROCESSING" });

      const rawDigits = msg.from.replace(/\D/g, "");
      const e164 = `+${rawDigits}`;
      const customerPhone = msg.from; // formato enviado por Meta

      // Credenciales de salida y adaptador de Meta. Se crea aquí porque también
      // se usa para descargar imágenes y notas de voz antes de llamar a la IA.
      const hasOutboundCredentials = Boolean(
        config.metaPhoneNumberId && config.metaSystemToken
      );
      const metaAdapter = hasOutboundCredentials
        ? new MetaCloudApiAdapter({
            phoneNumberId: config.metaPhoneNumberId!,
            systemToken: config.metaSystemToken!,
            appSecret: config.metaAppSecret,
          })
        : null;

      // Visión y transcripción: convierte fotos/audios en texto comprensible.
      const resolved = await resolveIncomingText(msg, metaAdapter);
      let userText = resolved.text;

      // -------------------------------------------------------------
      // 2. IDENTIFICACIÓN Y REGISTRO DEL CLIENTE POR TELÉFONO
      // -------------------------------------------------------------
      let customer = await prisma.customer.findFirst({
        where: {
          OR: [{ phone: customerPhone }, { phone: rawDigits }, { phone: e164 }],
        },
      });

      const profileName = msg.senderProfileName?.trim();

      if (!customer) {
        customer = await prisma.customer.create({
          data: {
            phone: e164,
            name: profileName || `Cliente WhatsApp (+${rawDigits})`,
          },
        });
      } else if (profileName && (!customer.name || customer.name.startsWith("Cliente WhatsApp"))) {
        // Actualizar con el nombre real del perfil de Meta si antes tenía nombre genérico
        customer = await prisma.customer.update({
          where: { id: customer.id },
          data: { name: profileName },
        });
      }

      // La ubicación compartida se guarda en el perfil del cliente para que la
      // IA pueda calcular el delivery sin volver a pedirla.
      if (msg.type === "location" && msg.location) {
        customer = await prisma.customer.update({
          where: { id: customer.id },
          data: {
            savedLatitude: msg.location.latitude,
            savedLongitude: msg.location.longitude,
            ...(resolved.locationLabel
              ? { lastLocationLabel: resolved.locationLabel }
              : {}),
          },
        });
      }

      // Si el cliente envió una foto de comprobante, se registra el pago y se
      // añade el resultado al contexto para que la IA responda con exactitud.
      if (resolved.receiptAnalysis?.isReceipt) {
        try {
          const receiptResult = await registerReceiptPayment({
            customerId: customer.id,
            analysis: resolved.receiptAnalysis,
            mediaId: resolved.mediaId,
            caption: msg.mediaCaption || null,
          });
          const receiptBlock = buildReceiptPromptBlock(receiptResult);
          if (receiptBlock) {
            userText = `${userText}\n\n${receiptBlock}`;
          }
        } catch (receiptError: any) {
          console.error(
            "[Meta Webhook] No se pudo registrar el comprobante:",
            receiptError?.message || receiptError
          );
        }
      }

      // -------------------------------------------------------------
      // 3. CONVERSACIÓN Y REGISTRO DE MENSAJE ENTRANTE EN BD
      // -------------------------------------------------------------
      // Si el cliente vuelve después de varios días, la conversación
      // anterior se resume, se cierra y se abre una nueva sesión. La
      // memoria estructurada y los resúmenes se conservan por cliente.
      const conversation = await ensureConversationSession(customer.id, "WHATSAPP");

      // Las ubicaciones en tiempo real llegan como varios mensajes seguidos.
      // Se guarda cada actualización en el perfil, pero solo se responde a la
      // primera de una ráfaga para no llenar el chat de respuestas repetidas.
      const previousCustomerMessage =
        msg.type === "location"
          ? await prisma.message.findFirst({
              where: { conversationId: conversation.id, sender: "CUSTOMER" },
              orderBy: { createdAt: "desc" },
              select: { mediaType: true, createdAt: true },
            })
          : null;

      // Guardar mensaje entrante del cliente con su identificador wamid
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          sender: "CUSTOMER",
          content: userText,
          mediaType: resolved.mediaType,
          latitude: msg.location?.latitude || null,
          longitude: msg.location?.longitude || null,
          rawPayload: JSON.stringify({
            wamid: msg.id,
            timestamp: msg.timestamp,
            profileName: profileName || null,
            direction: "inbound",
            mediaId: resolved.mediaId || null,
            mediaError: resolved.mediaError || null,
          }),
        },
      });

      if (
        msg.type === "location" &&
        previousCustomerMessage?.mediaType === "location" &&
        Date.now() - previousCustomerMessage.createdAt.getTime() < 90_000
      ) {
        recentWamids.set(msg.id, { timestamp: Date.now(), state: "COMPLETED" });
        continue;
      }

      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: new Date() },
      });

      // -------------------------------------------------------------
      // 4. VERIFICAR SI LA CONVERSACIÓN ESTÁ EN ATENCIÓN HUMANA
      // -------------------------------------------------------------
      if (conversation.status === "HUMAN_TAKEOVER") {
        console.log(
          `[Meta Webhook] Conversación ${conversation.id} en HUMAN_TAKEOVER. Asistente IA en pausa, esperando al operador.`
        );
        recentWamids.set(msg.id, { timestamp: Date.now(), state: "COMPLETED" });
        continue;
      }

      // -------------------------------------------------------------
      // 4.1 MANEJO DIRECTO DE BOTONES INTERACTIVOS Y ENCUESTAS
      // -------------------------------------------------------------
      if (msg.type === "interactive" && msg.interactiveResponseId && metaAdapter) {
        const responseId = msg.interactiveResponseId;

        // Botones de opciones enviados por la IA con `mostrar_opciones`.
        if (responseId.startsWith("opt_") || responseId.startsWith("option_")) {
          const resolvedOption = await resolveMetaPendingOption(
            conversation.id,
            responseId
          );
          if (resolvedOption) {
            userText = resolvedOption;
          }
        }

        // A) Respuestas rápidas configurables desde AI Studio (quick_0, quick_1...)
        if (responseId.startsWith("quick_")) {
          const quickIndex = parseInt(responseId.slice("quick_".length), 10);
          const quickConfig = await getAssistantConfig();
          const quickReply = quickConfig.quickReplies?.[quickIndex];
          if (quickReply?.message) {
            userText = quickReply.message;
          }
        }

        // B) Calificación post-entrega (rate_5_orderId)
        if (responseId.startsWith("rate_")) {
          const parts = responseId.split("_");
          const score = parseInt(parts[1], 10);
          const orderId = parts.slice(2).join("_");

          if (score >= 1 && score <= 5 && orderId) {
            await prisma.orderRating.upsert({
              where: { orderId },
              create: {
                orderId,
                rating: score,
                channel: "WHATSAPP",
              },
              update: {
                rating: score,
              },
            });

            const stars = "⭐".repeat(score);
            const thanksMsg =
              score >= 4
                ? `¡Muchas gracias por tu calificación de ${stars}! Nos alegra mucho haberte servido bien. ¡Te esperamos en tu próximo pedido en TropiGO! 🛵💨`
                : `Agradecemos tu calificación de ${stars}. Lamentamos los inconvenientes y tomaremos muy en cuenta tu opinión para seguir mejorando nuestro servicio en Ivirgarzama. 🙏`;

            await metaAdapter.sendMessage(customerPhone, thanksMsg);
            recentWamids.set(msg.id, { timestamp: Date.now(), state: "COMPLETED" });
            continue;
          }
        }

        // B) Menú rápido inicial
        if (responseId === "menu_delivery") {
          userText = "Quiero ver los restaurantes y pedir comida";
        } else if (responseId === "menu_mototaxi") {
          userText = "Quiero pedir un mototaxi";
        } else if (responseId === "menu_mandado") {
          userText = "Quiero pedir un mandado express";
        } else if (responseId === "menu_fidelidad") {
          userText = "Quiero consultar mi tarjeta de fidelidad y sellos";
        } else if (responseId === "confirm_order_yes") {
          userText = "Sí, confirmo mi pedido";
        } else if (responseId === "confirm_order_no") {
          userText = "No confirmo el pedido, deseo modificarlo";
        } else if (responseId === "pay_cash") {
          userText = "Voy a pagar en efectivo contra entrega";
        } else if (responseId === "pay_qr") {
          userText = "Voy a pagar con código QR o billetera móvil";
        }
      }

      // -------------------------------------------------------------
      // 4.2 VERIFICACIÓN DE HORARIO DE ATENCIÓN (A1)
      // -------------------------------------------------------------
      const scheduleCheck = await checkOperatingHours();
      if (!scheduleCheck.isOpen && metaAdapter) {
        if (scheduleCheck.offHoursPolicy === "TAKE_MESSAGE") {
          await metaAdapter.sendMessage(customerPhone, scheduleCheck.message);
          recentWamids.set(msg.id, { timestamp: Date.now(), state: "COMPLETED" });
          continue;
        }
      }

      // -------------------------------------------------------------
      // 5. RESPUESTA AUTOMÁTICA DEL ASISTENTE SEGÚN AI STUDIO
      // -------------------------------------------------------------
      if (!metaAdapter) {
        console.warn("[Meta Webhook] Credenciales de Meta no configuradas para responder automáticamente.");
        recentWamids.set(msg.id, { timestamp: Date.now(), state: "COMPLETED" });
        continue;
      }

      try {
        // Marcar leído en WhatsApp (doble check azul)
        metaAdapter.markAsRead(msg.id).catch((err) => {
          console.warn("[Meta Webhook] No se pudo marcar como leído en Meta:", err.message);
        });

        // -------------------------------------------------------------
        // 5.1 CONFIRMACIÓN EXPLÍCITA Y CREACIÓN ATÓMICA DEL PEDIDO
        // La confirmación se detecta en el servidor a partir del texto real
        // del cliente. El modelo de IA no puede autorizar un pedido.
        // -------------------------------------------------------------
        const safeConfirmation = isSafeExplicitConfirmation(userText);

        const pendingQuote = await prisma.orderQuote.findFirst({
          where: {
            customerId: customer.id,
            conversationId: conversation.id,
            status: "PENDIENTE",
            expiresAt: { gt: new Date() },
          },
          orderBy: { createdAt: "desc" },
        });

        // Verificar que el resumen de esa cotización fue realmente mostrado
        // en la conversación antes de aceptar la confirmación.
        const summaryShown = pendingQuote
          ? Boolean(
              await prisma.message.findFirst({
                where: {
                  conversationId: conversation.id,
                  sender: "ASSISTANT",
                  createdAt: { gte: pendingQuote.createdAt },
                  OR: [
                    { content: { contains: "RESUMEN DE TU PEDIDO" } },
                    { content: { contains: pendingQuote.totalAmount.toFixed(2) } },
                  ],
                },
                select: { id: true },
              })
            )
          : false;

        const lastAssistantMessage = await prisma.message.findFirst({
          where: { conversationId: conversation.id, sender: "ASSISTANT" },
          orderBy: { createdAt: "desc" },
        });
        const lastAssistantAskedConfirmation = Boolean(
          lastAssistantMessage && /confirm/i.test(lastAssistantMessage.content)
        );

        if (
          safeConfirmation &&
          pendingQuote &&
          summaryShown &&
          lastAssistantAskedConfirmation
        ) {
          const creation = await confirmAndCreateOrder(
            { quoteId: pendingQuote.id },
            {
              customerId: customer.id,
              conversationId: conversation.id,
              confirmationVerified: true,
              source: "WHATSAPP",
            }
          );

          const confirmationReply = creation.exitoso
            ? creation.mensajeConfirmacion ||
              `Tu pedido ${creation.orderNumber} fue registrado correctamente.`
            : `No pude registrar el pedido: ${
                creation.error || "intenta nuevamente o solicita ayuda a un operador."
              }`;

          const outboundWamid = await metaAdapter.sendMessage(
            customerPhone,
            confirmationReply
          );

          await prisma.message.create({
            data: {
              conversationId: conversation.id,
              sender: "ASSISTANT",
              content: confirmationReply,
              toolCallsJson: JSON.stringify([
                {
                  tool: "registrar_pedido",
                  args: { quoteId: pendingQuote.id },
                  result: creation,
                },
              ]),
              rawPayload: JSON.stringify({
                wamid: outboundWamid,
                deliveryStatus: "SENT",
                sentAt: new Date().toISOString(),
                direction: "outbound",
              }),
            },
          });

          recentWamids.set(msg.id, { timestamp: Date.now(), state: "COMPLETED" });
          continue;
        }

        // Si no hay cotización pendiente pero el cliente confirma un pedido
        // que ya fue creado, responder sin duplicar.
        if (safeConfirmation && !pendingQuote) {
          const recentConsumed = await prisma.orderQuote.findFirst({
            where: {
              customerId: customer.id,
              conversationId: conversation.id,
              status: "CONSUMIDA",
              consumedAt: { gte: new Date(Date.now() - 10 * 60 * 1000) },
            },
            orderBy: { consumedAt: "desc" },
            include: { order: true },
          });

          if (
            recentConsumed?.order &&
            lastAssistantMessage?.content.includes(recentConsumed.order.orderNumber)
          ) {
            const duplicateReply =
              `Tu pedido ${recentConsumed.order.orderNumber} ya está registrado. ` +
              `No se creó un duplicado.`;
            const outboundWamid = await metaAdapter.sendMessage(
              customerPhone,
              duplicateReply
            );
            await prisma.message.create({
              data: {
                conversationId: conversation.id,
                sender: "ASSISTANT",
                content: duplicateReply,
                rawPayload: JSON.stringify({
                  wamid: outboundWamid,
                  deliveryStatus: "SENT",
                  sentAt: new Date().toISOString(),
                  direction: "outbound",
                }),
              },
            });
            recentWamids.set(msg.id, { timestamp: Date.now(), state: "COMPLETED" });
            continue;
          }
        }

        // Contexto confiable para las herramientas. El modelo nunca recibe
        // confirmationVerified=true: la creación ya se resolvió arriba.
        const toolContext = {
          customerId: customer.id,
          conversationId: conversation.id,
          confirmationVerified: false,
          source: "WHATSAPP" as const,
        };

        const assistantConfig = await getAssistantConfig();
        const [realDataContext, memoryContext, loyaltyContext, locationContext] = await Promise.all([
          getRealDataContextPrompt(),
          buildCustomerMemoryPrompt(customer.id),
          buildCustomerLoyaltyPrompt(customer.id),
          buildCustomerLocationPrompt(customer.id),
        ]);

        // Si el operador eligió agendar fuera de horario, el modelo debe saberlo
        // para no prometer entrega inmediata ni inventar disponibilidad.
        const offHoursContext = !scheduleCheck.isOpen
          ? `[FUERA DE HORARIO DE ATENCIÓN]\n` +
            `El negocio está cerrado en este momento. ` +
            (scheduleCheck.nextOpenDay && scheduleCheck.nextOpenTime
              ? `El próximo horario de apertura es el día ${scheduleCheck.nextOpenDay} a las ${scheduleCheck.nextOpenTime} (hora Bolivia). `
              : "") +
            `Puedes tomar pedidos programados o reservas para ese horario, pero no prometas entrega inmediata ni atención presencial fuera de horario.`
          : "";

        const systemPrompt = buildSystemPrompt(
          assistantConfig,
          [realDataContext, memoryContext, loyaltyContext, locationContext, offHoursContext]
            .filter(Boolean)
            .join("\n\n")
        );

        // Recuperar contexto reciente de la conversación (últimos 10 mensajes)
        const recentMessages = await prisma.message.findMany({
          where: { conversationId: conversation.id },
          orderBy: { createdAt: "desc" },
          take: 10,
        });

        const chatHistory = recentMessages.reverse().map((m) => ({
          role:
            m.sender === "CUSTOMER"
              ? ("user" as const)
              : m.sender === "ASSISTANT"
              ? ("assistant" as const)
              : ("user" as const),
          content: m.content,
        }));

        // Motor único: Gemini (texto + visión + audio) con herramientas
        // conectadas a la base de datos y bucle de resultados.
        const aiResponse = await runAgentChat({
          messages: [{ role: "system", content: systemPrompt }, ...chatHistory],
          config: assistantConfig,
          toolContext,
          maxToolRounds: 3,
        });

        // Si se activó traspaso a operador humano
        if (aiResponse.operatorHandoff) {
          await prisma.conversation.update({
            where: { id: conversation.id },
            data: { status: "HUMAN_TAKEOVER", lastMessageAt: new Date() },
          });

          await prisma.handoffHistory.create({
            data: {
              conversationId: conversation.id,
              reason: "Detección de reclamo o solicitud de operador según reglas de AI Studio",
              action: "TAKEOVER",
            },
          });
        }

        const replyText = ensureEmoji(
          sanitizeAssistantReply(aiResponse.content?.trim() || "") ||
            "¿En qué te ayudo? Escribe *menú* para ver las opciones."
        );

        // -------------------------------------------------------------
        // ENVÍO DE RESPUESTA INTERACTIVA O MULTIMODAL SEGÚN HERRAMIENTAS
        // -------------------------------------------------------------
        const wantsLocation = Boolean(
          aiResponse.toolCalls?.some(
            (call) => call.tool === "solicitar_ubicacion"
          )
        );

        const visualCatalogCall = aiResponse.toolCalls?.find(
          (call) => call.tool === "mostrar_catalogo_visual"
        );

        const hasSummaryQuote = Boolean(
          aiResponse.toolCalls?.some(
            (call) => call.tool === "preparar_resumen_pedido"
          )
        );

        // Opciones táctiles de la IA (`mostrar_opciones`). No reemplaza al
        // resumen oficial del pedido ni a la solicitud de ubicación.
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
        const metaOptions: Array<{ id: string; title: string; mensaje: string }> =
          Array.isArray(optionsCall?.result?.opciones)
            ? optionsCall!.result.opciones
                .slice(0, 3)
                .map((option: any, index: number) => ({
                  id: String(option?.id || `opt_${index}`),
                  title: String(option?.titulo || "").trim().slice(0, 20),
                  mensaje: String(option?.mensaje || "").trim(),
                }))
                .filter((option: any) => option.title && option.mensaje)
            : [];
        const optionsBody = optionsCall?.result?.texto?.trim()
          ? ensureEmoji(
              sanitizeAssistantReply(String(optionsCall.result.texto)) || replyText
            )
          : replyText;
        const optionsWillBeSent =
          !wantsLocation && !hasSummaryQuote && metaOptions.length >= 2;
        const finalReplyText = optionsWillBeSent ? optionsBody : replyText;

        let outboundWamid = "";

        // 1. Si la IA pidió ubicación mediante botón nativo
        if (wantsLocation) {
          outboundWamid = await metaAdapter
            .sendLocationRequest(customerPhone, replyText)
            .catch(() => metaAdapter.sendMessage(customerPhone, replyText));
        }
        // 2. Si la IA cotizó un pedido oficial, mostrar botones interactivos de Confirmación
        else if (hasSummaryQuote) {
          outboundWamid = await metaAdapter
            .sendInteractiveButtons(customerPhone, replyText, [
              { id: "confirm_order_yes", title: "✅ Sí, confirmo" },
              { id: "confirm_order_no", title: "❌ Modificar" },
              { id: "pay_qr", title: "📱 Pagar con QR" },
            ])
            .catch(() => metaAdapter.sendMessage(customerPhone, replyText));
        }
        // 3. Opciones concretas ofrecidas por la IA (2-3 botones táctiles)
        else if (optionsWillBeSent) {
          const optionButtons = metaOptions.map((option) => ({
            id: option.id,
            title: option.title,
          }));
          const numberedFallback =
            `${optionsBody}\n\n` +
            optionButtons
              .map((option, index) => `${index + 1}. ${option.title}`)
              .join("\n");
          outboundWamid = await metaAdapter
            .sendInteractiveButtons(customerPhone, optionsBody, optionButtons)
            .catch(() =>
              metaAdapter.sendMessage(customerPhone, numberedFallback)
            );
        }
        // 4. Saludo inicial o menú principal si el cliente escribe un saludo simple
        else if (
          /^(hola|buenas|buenos dias|buenas tardes|buenas noches|menu|opciones|empezar|inicio|tropibot)\b/i.test(
            (userText || "").trim().toLowerCase()
          ) &&
          !aiResponse.toolCalls?.length
        ) {
          const quickReplies = (assistantConfig.quickReplies || [])
            .filter((q) => q && q.enabled !== false && q.label?.trim() && q.message?.trim())
            .slice(0, 3);
          const quickButtons = quickReplies.map((q, index) => ({
            id: `quick_${index}`,
            title: q.label.trim().slice(0, 20),
          }));

          outboundWamid =
            quickButtons.length > 0
              ? await metaAdapter
                  .sendInteractiveButtons(customerPhone, replyText, quickButtons)
                  .catch(() => metaAdapter.sendMessage(customerPhone, replyText))
              : await metaAdapter.sendMessage(customerPhone, replyText);
        }
        // 5. Mensaje de texto estándar
        else {
          outboundWamid = await metaAdapter.sendMessage(customerPhone, replyText);
        }

        // 5. Envío de fotos del catálogo si la IA ejecutó 'mostrar_catalogo_visual'
        if (visualCatalogCall?.result?.menu) {
          const itemsConFoto = (visualCatalogCall.result.menu as any[]).filter(
            (item: any) => item.tieneFoto && item.fotoUrl
          );
          // Enviar hasta 3 fotos destacadas para no saturar la conexión de WhatsApp
          for (const item of itemsConFoto.slice(0, 3)) {
            const caption = `🍽️ *${item.nombre}* - ${item.precio}\n${
              item.descripcion || ""
            }`.trim();
            // Meta Cloud API exige una URL https pública (no data URL).
            const imageUrl = toAbsoluteImageUrl(item.fotoUrl);
            if (!imageUrl) continue;
            await metaAdapter
              .sendImage(customerPhone, imageUrl, caption)
              .then(async () => {
                await prisma.message
                  .create({
                    data: {
                      conversationId: conversation.id,
                      sender: "ASSISTANT",
                      content: caption,
                      mediaType: "image",
                      mediaUrl: imageUrl,
                      providerModel: "tool/catalogo-visual",
                    },
                  })
                  .catch(() => {});
              })
              .catch((err) => {
                console.warn("[Meta Webhook] No se pudo enviar foto del plato:", err.message);
              });
          }
        }

        // 6. Ubicación GPS real solicitada por la IA (local, plaza o comercio)
        const locationCall = aiResponse.toolCalls?.find(
          (call) => call.tool === "enviar_ubicacion"
        );
        if (locationCall?.result?.enviarUbicacion && locationCall.result.ubicacion) {
          const ubicacion = locationCall.result.ubicacion;
          const latitude = Number(ubicacion.latitude);
          const longitude = Number(ubicacion.longitude);
          if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
            await metaAdapter
              .sendLocation(customerPhone, {
                latitude,
                longitude,
                name: ubicacion.nombre,
                address: ubicacion.direccion,
              })
              .then(async () => {
                await prisma.message
                  .create({
                    data: {
                      conversationId: conversation.id,
                      sender: "ASSISTANT",
                      content: ubicacion.direccion || ubicacion.nombre || "Ubicación",
                      mediaType: "location",
                      latitude,
                      longitude,
                      providerModel: "tool/ubicacion",
                    },
                  })
                  .catch(() => {});
              })
              .catch((err) => {
                console.warn("[Meta Webhook] No se pudo enviar la ubicación:", err.message);
              });
          }
        }

        // 7. QR personal de fidelidad como foto. El QR lleva solo el código
        // TGO y nunca se envía un enlace.
        const loyaltyQrCall = aiResponse.toolCalls?.find(
          (call) =>
            (call.tool === "enviar_qr_fidelidad" ||
              call.tool === "registrar_nombre_fidelidad") &&
            call.result?.enviarQrFidelidad
        );
        if (loyaltyQrCall?.result?.enviarQrFidelidad) {
          const qrResult = loyaltyQrCall.result;
          const qrImageUrl = toAbsoluteImageUrl(qrResult.imageUrl);
          const qrName = String(qrResult.nombre || "").trim();
          const qrGeneric = !qrName || /^Cliente WhatsApp/i.test(qrName);
          const qrCaption =
            `🎁 *${qrGeneric ? "Tu tarjeta TropiGO" : `Tarjeta de ${qrName}`}*\n` +
            `Código ${qrResult.codigo || "-"} · ${Number(qrResult.sellos || 0)}/${Number(
              qrResult.sellosParaPremio || 0
            )} sellos\n` +
            `Sellos digitales: cada pedido entregado suma 1. Escanea el QR para abrir tu tarjeta y girar la ruleta.`;
          if (qrImageUrl) {
            await metaAdapter
              .sendImage(customerPhone, qrImageUrl, qrCaption)
              .then(async () => {
                await prisma.message
                  .create({
                    data: {
                      conversationId: conversation.id,
                      sender: "ASSISTANT",
                      content: qrCaption,
                      mediaType: "image",
                      mediaUrl: qrImageUrl,
                      providerModel: "tool/fidelidad-qr",
                    },
                  })
                  .catch(() => {});
              })
              .catch(async () => {
                const fallback = `🎁 Tu tarjeta TropiGO · código ${qrResult.codigo || "-"}. Muestra ese código en caja para sumar tus sellos.`;
                await metaAdapter.sendMessage(customerPhone, fallback).catch(() => {});
              });
          } else {
            const qrText = `🎁 Tu tarjeta TropiGO · código ${qrResult.codigo || "-"}. Muestra ese código en caja para sumar tus sellos.`;
            await metaAdapter.sendMessage(customerPhone, qrText).catch(() => {});
            await prisma.message
              .create({
                data: {
                  conversationId: conversation.id,
                  sender: "ASSISTANT",
                  content: qrText,
                  mediaType: "text",
                  providerModel: "tool/fidelidad-qr",
                },
              })
              .catch(() => {});
          }
        }

        // 8. Foto del QR de pago configurado
        const paymentQrCall = aiResponse.toolCalls?.find(
          (call) => call.tool === "enviar_qr_pago"
        );
        if (paymentQrCall?.result?.enviarQrPago && paymentQrCall.result.url) {
          const methodName = paymentQrCall.result?.metodo?.nombre || "QR de pago";
          const caption = `📱 *${methodName}*\nEscanea el QR y envía tu comprobante.`;
          await metaAdapter
            .sendImage(customerPhone, paymentQrCall.result.url, caption)
            .then(async () => {
              await prisma.message
                .create({
                  data: {
                    conversationId: conversation.id,
                    sender: "ASSISTANT",
                    content: caption,
                    mediaType: "image",
                    mediaUrl: paymentQrCall.result.url,
                    providerModel: "tool/pago-qr",
                  },
                })
                .catch(() => {});
            })
            .catch((err) => {
              console.warn("[Meta Webhook] No se pudo enviar el QR de pago:", err.message);
            });
        }

        // Guardar mensaje saliente del asistente con su wamid, herramientas usadas y estado inicial SENT
        await prisma.message.create({
          data: {
            conversationId: conversation.id,
            sender: "ASSISTANT",
            content: finalReplyText,
            toolCallsJson: aiResponse.toolCalls ? JSON.stringify(aiResponse.toolCalls) : null,
            providerModel: `${aiResponse.provider}/${aiResponse.model}`,
            tokensUsed: aiResponse.tokensUsed || null,
            latencyMs: aiResponse.latencyMs || null,
            rawPayload: JSON.stringify({
              wamid: outboundWamid,
              deliveryStatus: "SENT",
              sentAt: new Date().toISOString(),
              direction: "outbound",
            }),
          },
        });
      } catch (aiErr: any) {
        console.error("[Meta Webhook] Error durante la inferencia o envío de IA:", aiErr);

        // En caso de fallo de IA, no tumbar el webhook. Notificar y pausar para atención humana.
        await prisma.conversation.update({
          where: { id: conversation.id },
          data: { status: "HUMAN_TAKEOVER", lastMessageAt: new Date() },
        });

        const assistantConfig = await getAssistantConfig();
        await prisma.activityLog.create({
          data: {
            action: "AI_INFERENCE_FALLBACK",
            entityName: "Conversation",
            entityId: conversation.id,
            provider: assistantConfig?.activeProvider || "AI",
            channel: "whatsapp",
            status: "warning",
            detailsJson: JSON.stringify({ error: aiErr.message }),
            errorText: aiErr.message,
          },
        });
      }

      recentWamids.set(msg.id, { timestamp: Date.now(), state: "COMPLETED" });
    }

    return NextResponse.json({
      status: "processed",
      messagesCount: incomingMessages.length,
      statusesCount: statuses.length,
    });
  } catch (err: any) {
    console.error("[Meta Webhook] Error al procesar webhook de Meta:", err);
    // Respondemos 200 con reporte de error interno para evitar tormenta de reintentos de Meta
    return NextResponse.json(
      { status: "error_handled", error: err.message || "Webhook processing error" },
      { status: 200 }
    );
  }
}

/**
 * Actualiza el estado de entrega (sent, delivered, read, failed) de un mensaje
 * buscando el wamid en rawPayload.
 */
async function processMessageStatusUpdate(status: IncomingWhatsAppStatus) {
  try {
    if (!status.id) return;

    const message = await prisma.message.findFirst({
      where: {
        rawPayload: {
          contains: status.id,
        },
      },
    });

    if (!message) {
      return;
    }

    let payloadObj: any = {};
    try {
      payloadObj = JSON.parse(message.rawPayload || "{}");
    } catch {
      payloadObj = {};
    }

    const statusHierarchy: Record<string, number> = {
      PENDING: 0,
      SENT: 1,
      DELIVERED: 2,
      READ: 3,
      FAILED: 4,
    };

    const currentDelivery = payloadObj.deliveryStatus || "PENDING";
    const currentRank = statusHierarchy[currentDelivery] ?? 0;
    const newDelivery = status.status.toUpperCase();
    const newRank = statusHierarchy[newDelivery] ?? 0;

    // Solo avanzar de estado a menos que sea fallo
    if (newRank >= currentRank || status.status === "failed") {
      payloadObj.deliveryStatus = newDelivery;
      payloadObj[`${status.status}At`] = new Date(status.timestamp).toISOString();
      if (status.errors) {
        payloadObj.errors = status.errors;
      }

      await prisma.message.update({
        where: { id: message.id },
        data: {
          rawPayload: JSON.stringify(payloadObj),
        },
      });

      console.log(`[Meta Webhook] Estado de mensaje ${status.id} actualizado a ${newDelivery}.`);
    }
  } catch (err: any) {
    console.warn(`[Meta Webhook] No se pudo actualizar estado para wamid ${status.id}:`, err.message);
  }
}
