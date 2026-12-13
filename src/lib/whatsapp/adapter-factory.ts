import { IWhatsAppProvider } from "./types";
import { getActiveMetaAdapter } from "./meta-manager";
import { getWorkerBaseUrl } from "./worker-url";

export class WhatsAppAdapterFactory {
  /**
   * Obtiene el proveedor de WhatsApp activo.
   * Prioridad 1: Meta Cloud API oficial SOLO si está verificada como CONNECTED.
   * Prioridad 2: Worker Baileys (QR / celular vinculado) vía WORKER_URL.
   * Si Meta falla en un envío puntual, se reintenta por el worker.
   */
  static async getAdapter(): Promise<IWhatsAppProvider> {
    const workerProvider = this.buildWorkerProvider();
    const metaAdapter = await getActiveMetaAdapter();

    if (!metaAdapter) {
      return workerProvider;
    }

    const withFallback = async <T>(
      run: () => Promise<T>,
      retry: () => Promise<T>
    ): Promise<T> => {
      try {
        return await run();
      } catch (error: any) {
        console.warn(
          "[WhatsAppAdapterFactory] Meta Cloud API falló, reintentando por el worker Baileys:",
          error?.message || error
        );
        return retry();
      }
    };

    return {
      sendMessage: (to, text) =>
        withFallback(
          () => metaAdapter.sendMessage(to, text),
          () => workerProvider.sendMessage(to, text)
        ),
      sendInteractiveButtons: (to, text, buttons) =>
        withFallback(
          () => metaAdapter.sendInteractiveButtons(to, text, buttons),
          () => workerProvider.sendInteractiveButtons(to, text, buttons)
        ),
      sendInteractiveList: (to, header, body, sections) =>
        withFallback(
          () => metaAdapter.sendInteractiveList(to, header, body, sections),
          () => workerProvider.sendInteractiveList(to, header, body, sections)
        ),
      sendLocationRequest: (to, text) =>
        withFallback(
          () => metaAdapter.sendLocationRequest(to, text),
          () => workerProvider.sendLocationRequest(to, text)
        ),
      markAsRead: (messageId) => metaAdapter.markAsRead(messageId),
      sendPresenceTyping: (to) => metaAdapter.sendPresenceTyping(to),
      sendImage: (to, imageUrl, caption) =>
        withFallback(
          () => metaAdapter.sendImage(to, imageUrl, caption),
          () => workerProvider.sendImage(to, imageUrl, caption)
        ),
      sendLocation: (to, location) =>
        withFallback(
          () => metaAdapter.sendLocation(to, location),
          () => workerProvider.sendLocation(to, location)
        ),
    };
  }

  private static buildWorkerProvider(): IWhatsAppProvider {
    const workerBase = getWorkerBaseUrl();
    const workerUrl = `${workerBase}/send-message`;
    // Render y Vercel pueden guardar un salto de línea al final al pegar la
    // variable. El worker ya lo ignora, pero el header HTTP no admite saltos,
    // así que se envía siempre limpio.
    const workerSecret = process.env.WORKER_SECRET?.trim();

    const sendViaWorker = async (to: string, text: string, buttons?: any[]): Promise<string> => {
      try {
        const res = await fetch(workerUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(workerSecret ? { "x-worker-secret": workerSecret } : {}),
          },
          body: JSON.stringify({ phone: to, text, buttons }),
          signal: AbortSignal.timeout(10_000),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            return data.id || "baileys_sent";
          }
        }
      } catch (error: any) {
        console.warn(
          `[WhatsAppAdapterFactory] Falló el envío a ${to} por ${workerUrl}:`,
          error?.message || error
        );
      }

      console.warn(
        `[WhatsAppAdapterFactory] No se pudo enviar mensaje a ${to}. Ni Meta Cloud API ni el worker Baileys (${workerBase}) respondieron.`
      );
      throw new Error(
        `WhatsApp no está activo en este momento. Verifica que el worker esté encendido y que WORKER_URL apunte a él (${workerBase}).`
      );
    };

    return {
      async sendMessage(to: string, text: string): Promise<string> {
        return sendViaWorker(to, text);
      },

      async sendInteractiveButtons(to, text, buttons) {
        return sendViaWorker(to, text, buttons);
      },

      async sendInteractiveList(to, header, body, sections) {
        let menu = `📋 *${header}*\n\n${body}\n\n`;
        sections.forEach((sec) => {
          menu += `*--- ${sec.title.toUpperCase()} ---*\n`;
          sec.rows.forEach((row) => {
            menu += `• *${row.title}*${row.description ? ` - ${row.description}` : ""}\n`;
          });
          menu += `\n`;
        });
        return sendViaWorker(to, menu.trim());
      },

      async sendLocationRequest(to, text) {
        const msg = `${text}\n\n👉 *Pulsa el clip 📎 o botón (+) > Ubicación > Enviar mi ubicación actual*`;
        return sendViaWorker(to, msg);
      },

      async markAsRead() {},
      async sendPresenceTyping() {},
      async sendImage(to, imageUrl, caption) {
        return sendViaWorker(to, caption ? `${caption}\n${imageUrl}` : imageUrl);
      },

      async sendLocation(to, location) {
        const maps = `https://www.google.com/maps?q=${location.latitude},${location.longitude}`;
        const text = [
          location.name ? `📍 *${location.name}*` : "📍 Ubicación",
          location.address || "",
          maps,
        ]
          .filter(Boolean)
          .join("\n");
        return sendViaWorker(to, text);
      },
    };
  }
}
