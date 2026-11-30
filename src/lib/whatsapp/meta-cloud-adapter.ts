import crypto from "crypto";
import {
  IWhatsAppProvider,
  InteractiveButton,
  ListSection,
  IncomingWhatsAppMessage,
  IncomingWhatsAppStatus,
} from "./types";

export interface MetaConfig {
  phoneNumberId: string;
  systemToken: string;
  appSecret?: string;
  apiVersion?: string;
}

export class MetaCloudApiAdapter implements IWhatsAppProvider {
  private phoneNumberId: string;
  private systemToken: string;
  private appSecret?: string;
  private baseUrl: string;

  constructor(config: MetaConfig) {
    this.phoneNumberId = config.phoneNumberId;
    this.systemToken = config.systemToken;
    this.appSecret = config.appSecret;
    const version = config.apiVersion || "v21.0";
    this.baseUrl = `https://graph.facebook.com/${version}/${this.phoneNumberId}`;
  }

  private cleanPhone(phone: string): string {
    return phone.replace(/\D/g, "");
  }

  private async request(endpoint: string, body: any): Promise<any> {
    const url = endpoint.startsWith("http") ? endpoint : `${this.baseUrl}/${endpoint}`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.systemToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        `Meta Cloud API Error [${res.status}]: ${JSON.stringify(errData)}`
      );
    }

    return res.json();
  }

  async sendMessage(to: string, text: string): Promise<string> {
    const recipient = this.cleanPhone(to);
    const response = await this.request("messages", {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: recipient,
      type: "text",
      text: {
        preview_url: false,
        body: text,
      },
    });

    return response.messages?.[0]?.id || "meta_sent";
  }

  async sendInteractiveButtons(
    to: string,
    text: string,
    buttons: InteractiveButton[]
  ): Promise<string> {
    const recipient = this.cleanPhone(to);
    // WhatsApp Cloud API permite un máximo de 3 botones interactivos de tipo reply
    const formattedButtons = buttons.slice(0, 3).map((btn) => ({
      type: "reply",
      reply: {
        id: btn.id,
        title: btn.title.slice(0, 20), // Máximo 20 caracteres por título en Meta
      },
    }));

    const response = await this.request("messages", {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: recipient,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text },
        action: { buttons: formattedButtons },
      },
    });

    return response.messages?.[0]?.id || "meta_sent";
  }

  async sendInteractiveList(
    to: string,
    header: string,
    body: string,
    sections: ListSection[]
  ): Promise<string> {
    const recipient = this.cleanPhone(to);

    const formattedSections = sections.map((sec) => ({
      title: sec.title.slice(0, 24),
      rows: sec.rows.slice(0, 10).map((row) => ({
        id: row.id,
        title: row.title.slice(0, 24),
        description: row.description ? row.description.slice(0, 72) : undefined,
      })),
    }));

    const response = await this.request("messages", {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: recipient,
      type: "interactive",
      interactive: {
        type: "list",
        header: {
          type: "text",
          text: header.slice(0, 60),
        },
        body: { text: body.slice(0, 1024) },
        action: {
          button: "Ver Opciones",
          sections: formattedSections,
        },
      },
    });

    return response.messages?.[0]?.id || "meta_sent";
  }

  async sendLocationRequest(to: string, text: string): Promise<string> {
    const recipient = this.cleanPhone(to);
    // WhatsApp Cloud API Location Request Message
    const response = await this.request("messages", {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: recipient,
      type: "interactive",
      interactive: {
        type: "location_request_message",
        body: {
          text:
            text ||
            "📍 Por favor comparte tu ubicación exacta para calcular tu tarifa y enviar tu pedido.",
        },
        action: {
          name: "send_location",
        },
      },
    }).catch(async () => {
      // Fallback a texto explicativo si el número no soporta location_request_message
      return this.sendMessage(
        recipient,
        `${text}\n\n👉 *Pulsa el icono de adjuntar (clip) > Ubicación > Enviar mi ubicación actual*`
      );
    });

    return typeof response === "string" ? response : response.messages?.[0]?.id || "meta_sent";
  }

  async markAsRead(messageId: string): Promise<void> {
    try {
      await this.request("messages", {
        messaging_product: "whatsapp",
        status: "read",
        message_id: messageId,
      });
    } catch (e) {
      console.warn("No se pudo marcar mensaje como leído en Meta:", e);
    }
  }

  async sendPresenceTyping(to: string): Promise<void> {
    // La Cloud API oficial no tiene endpoint directo para 'composing' libre fuera de templates,
    // pero responder rápido es la mejor práctica. Método no-op seguro para la API oficial.
    return Promise.resolve();
  }

  async sendImage(to: string, imageUrl: string, caption?: string): Promise<string> {
    const recipient = this.cleanPhone(to);
    const response = await this.request("messages", {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: recipient,
      type: "image",
      image: {
        link: imageUrl,
        ...(caption ? { caption } : {}),
      },
    });
    return response.messages?.[0]?.id || "meta_sent";
  }

  async sendLocation(
    to: string,
    location: {
      latitude: number;
      longitude: number;
      name?: string;
      address?: string;
    }
  ): Promise<string> {
    const recipient = this.cleanPhone(to);
    const response = await this.request("messages", {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: recipient,
      type: "location",
      location: {
        latitude: location.latitude,
        longitude: location.longitude,
        ...(location.name ? { name: location.name } : {}),
        ...(location.address ? { address: location.address } : {}),
      },
    });
    return response.messages?.[0]?.id || "meta_sent";
  }

  /**
   * Valida la firma criptográfica HMAC-SHA256 del Webhook de Meta
   */
  static validateSignature(
    rawBody: string,
    signatureHeader: string | null,
    appSecret: string
  ): boolean {
    if (!signatureHeader || !appSecret) return false;
    const [algorithm, signature] = signatureHeader.split("=");
    if (algorithm !== "sha256" || !signature) return false;

    const hmac = crypto.createHmac("sha256", appSecret);
    const expected = hmac.update(rawBody).digest("hex");

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  /**
   * Extrae y normaliza los mensajes entrantes del payload de Meta
   */
  static parseWebhookMessages(body: any): IncomingWhatsAppMessage[] {
    const results: IncomingWhatsAppMessage[] = [];
    if (!body?.entry) return results;

    for (const entry of body.entry) {
      for (const change of entry.changes || []) {
        const value = change.value;
        if (!value?.messages) continue;

        // Extraer nombre de perfil de contactos si Meta lo suministra
        const contactMap = new Map<string, string>();
        if (Array.isArray(value.contacts)) {
          for (const c of value.contacts) {
            if (c.wa_id && c.profile?.name) {
              contactMap.set(c.wa_id, c.profile.name);
            }
          }
        }

        for (const msg of value.messages) {
          const profileName = contactMap.get(msg.from) || value.contacts?.[0]?.profile?.name;

          const base: IncomingWhatsAppMessage = {
            id: msg.id,
            from: msg.from,
            senderProfileName: profileName,
            timestamp: parseInt(msg.timestamp, 10) * 1000,
            type: "other",
            raw: msg,
          };

          if (msg.type === "text") {
            base.type = "text";
            base.text = msg.text?.body;
          } else if (msg.type === "audio" || msg.type === "voice") {
            base.type = "audio";
            base.audioMediaId = msg.audio?.id || msg.voice?.id;
          } else if (msg.type === "image") {
            base.type = "image";
            base.imageMediaId = msg.image?.id;
            base.mediaCaption = msg.image?.caption;
            base.text = msg.image?.caption || "[Foto recibida por WhatsApp]";
          } else if (msg.type === "document") {
            base.type = "document";
            base.documentMediaId = msg.document?.id;
            base.mediaCaption = msg.document?.filename || msg.document?.caption;
            base.text = msg.document?.filename ? `[Documento: ${msg.document.filename}]` : "[Documento adjunto]";
          } else if (msg.type === "location") {
            base.type = "location";
            base.location = {
              latitude: msg.location.latitude,
              longitude: msg.location.longitude,
              name: msg.location.name,
              address: msg.location.address,
            };
          } else if (msg.type === "interactive") {
            base.type = "interactive";
            if (msg.interactive?.type === "button_reply") {
              base.interactiveResponseId = msg.interactive.button_reply.id;
              base.text = msg.interactive.button_reply.title;
            } else if (msg.interactive?.type === "list_reply") {
              base.interactiveResponseId = msg.interactive.list_reply.id;
              base.text = msg.interactive.list_reply.title;
            }
          }

          results.push(base);
        }
      }
    }

    return results;
  }

  /**
   * Extrae y normaliza las confirmaciones de estado (sent, delivered, read, failed)
   * que envía Meta Cloud API.
   */
  static parseWebhookStatuses(body: any): IncomingWhatsAppStatus[] {
    const statuses: IncomingWhatsAppStatus[] = [];
    if (!body?.entry) return statuses;

    for (const entry of body.entry) {
      for (const change of entry.changes || []) {
        const value = change.value;
        if (!value?.statuses || !Array.isArray(value.statuses)) continue;

        for (const st of value.statuses) {
          if (!st.id || !st.status) continue;
          statuses.push({
            id: st.id,
            status: st.status as "sent" | "delivered" | "read" | "failed",
            recipientId: st.recipient_id || "",
            timestamp: parseInt(st.timestamp, 10) * 1000 || Date.now(),
            errors: st.errors,
            conversation: st.conversation,
            pricing: st.pricing,
          });
        }
      }
    }

    return statuses;
  }

  /**
   * Descarga un medio desde Meta Graph API y devuelve también su MIME type
   * real (audio/ogg, image/jpeg, etc.) para pasarlo al motor multimodal.
   */
  async downloadMediaWithMetadata(
    mediaId: string
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const mediaRes = await fetch(`https://graph.facebook.com/v21.0/${mediaId}`, {
      headers: { Authorization: `Bearer ${this.systemToken}` },
    });
    if (!mediaRes.ok) {
      throw new Error(`No se pudo obtener la URL del medio (HTTP ${mediaRes.status})`);
    }

    const mediaInfo = await mediaRes.json();
    if (!mediaInfo?.url) {
      throw new Error("Meta no devolvió una URL válida para el medio.");
    }

    const binaryRes = await fetch(mediaInfo.url, {
      headers: { Authorization: `Bearer ${this.systemToken}` },
    });
    if (!binaryRes.ok) {
      throw new Error(`No se pudo descargar el medio (HTTP ${binaryRes.status})`);
    }

    const arrayBuf = await binaryRes.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuf),
      mimeType:
        mediaInfo.mime_type ||
        binaryRes.headers.get("content-type") ||
        "application/octet-stream",
    };
  }

  /**
   * Compatibilidad: devuelve solo el buffer binario del medio.
   */
  async downloadMedia(mediaId: string): Promise<Buffer> {
    return (await this.downloadMediaWithMetadata(mediaId)).buffer;
  }
}
