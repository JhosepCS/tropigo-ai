import { getLoyaltySummary } from "../../loyalty/service";
import { OrderToolContext } from "../../orders/order-service";
import { IAssistantTool } from "./types";

/**
 * Prepara la foto del QR personal de fidelidad del cliente de esta
 * conversación. La imagen la genera y la envía el canal (worker/webhook).
 */
export const loyaltyQrTool: IAssistantTool = {
  name: "enviar_qr_fidelidad",
  description:
    "Genera y envía la foto del QR personal de fidelidad del cliente de esta conversación, con su código TGO y sus sellos actuales. " +
    "Úsala cuando el cliente pida 'mi QR', 'mi tarjeta', 'mándame el QR de fidelidad' o quiera mostrar su tarjeta en caja.",
  parameters: {
    type: "object",
    properties: {},
    required: [],
  },
  async execute(_args: unknown, context?: OrderToolContext) {
    try {
      if (!context?.customerId) {
        return {
          error:
            "No pude identificar al cliente de esta conversación. Pídele que escriba desde su WhatsApp registrado.",
        };
      }

      const summary = await getLoyaltySummary(context.customerId);
      const nextTarget =
        !summary.firstWheelClaimed &&
        summary.stamps < summary.firstStampsNeeded
          ? summary.firstStampsNeeded
          : summary.stampsNeeded;

      return {
        enviarQrFidelidad: true,
        codigo: summary.code,
        imageUrl: `/api/public/loyalty-qr/${summary.code}`,
        nombre: summary.customerName,
        necesitaNombre: /^Cliente WhatsApp/i.test(summary.customerName),
        sellos: summary.stamps,
        sellosParaPremio: nextTarget,
        primeraRuletaEnElServicio: summary.firstPrizeAt,
        ruletaFinalEnElServicio: summary.stampsRequired,
        premioDisponible: summary.rewardAvailable,
        primeraRuletaDisponible: summary.firstRewardAvailable,
        premioDescripcion: summary.rewardDescription,
        programaActivo: summary.programEnabled,
        mensaje: summary.programEnabled
          ? `🎁 *Tu QR de fidelidad*\n${summary.code} · ${summary.stamps}/${nextTarget} sellos\nMuéstralo en caja para sumar.`
          : "🎁 El programa de fidelidad está pausado; tus sellos se conservan.",
        instruccionParaAsistente:
          "El canal enviará la imagen del QR. Confirma en una línea que ese es su QR personal y recuérdale que cada pedido entregado suma un sello digital que se ve al escanearlo en caja. " +
          "Hay dos ruletas: la primera en el servicio " +
          `${summary.firstPrizeAt} (no reinicia sellos) y la final en el servicio ${summary.stampsRequired} (reinicia la tarjeta). ` +
          "No envíes enlaces ni URLs. Si necesitaNombre es true, ofrécele poner su nombre o alias en la tarjeta con registrar_nombre_fidelidad. No inventes sellos ni premios.",
      };
    } catch (error: any) {
      console.error("[Tool: enviar_qr_fidelidad] Error:", error);
      return { error: `No se pudo generar el QR de fidelidad: ${error.message}` };
    }
  },
};
