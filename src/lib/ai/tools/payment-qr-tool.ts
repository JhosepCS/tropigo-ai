import { getAppUrl } from "../../app-url";
import { getEnabledPaymentMethods } from "../../payments/service";
import { IAssistantTool } from "./types";

/**
 * Devuelve la URL pública de la imagen del QR de pago configurado (QR Simple,
 * Tigo Money, Yape, etc.). El canal la envía como foto de WhatsApp.
 */
export const paymentQrTool: IAssistantTool = {
  name: "enviar_qr_pago",
  description:
    "Envía la foto del QR de pago del negocio (QR Simple, Tigo Money, Yape, ZAS, Altoke o transferencia) cuando el cliente pida 'mándame el QR', 'cómo pago' o 'quiero pagar por QR'. " +
    "No confirma pagos: solo muestra el QR y pide reportar el comprobante.",
  parameters: {
    type: "object",
    properties: {
      metodo: {
        type: "string",
        description:
          "Nombre o id opcional del método de pago (ej: 'qr-simple', 'tigo-money', 'yape'). Si se omite, se usa el primer método con QR disponible.",
      },
    },
    required: [],
  },
  async execute(args: { metodo?: string }) {
    try {
      const methods = await getEnabledPaymentMethods();
      const term = String(args?.metodo || "").trim().toLowerCase();

      const withQr = methods.filter((m) => Boolean(m.qrImage));
      if (withQr.length === 0) {
        return {
          enviarQrPago: false,
          mensaje:
            "El negocio todavía no tiene un QR de pago cargado. Ofrece efectivo o pide a un operador que comparta los datos de la cuenta.",
          metodos: methods.map((m) => ({
            id: m.id,
            nombre: m.label,
            tipo: m.type,
            titular: m.accountName || null,
            cuenta: m.accountNumber || null,
          })),
        };
      }

      const selected =
        (term &&
          withQr.find(
            (m) =>
              m.id.toLowerCase() === term ||
              m.label.toLowerCase().includes(term) ||
              m.type.toLowerCase() === term
          )) ||
        withQr[0];

      const url = `${getAppUrl()}/api/public/payment-qr/${encodeURIComponent(
        selected.id
      )}`;

      return {
        enviarQrPago: true,
        metodo: {
          id: selected.id,
          nombre: selected.label,
          tipo: selected.type,
          titular: selected.accountName || null,
          cuenta: selected.accountNumber || null,
          instrucciones: selected.instructions || "",
        },
        url,
        mensaje: `📱 *${selected.label}*\n${
          selected.accountName ? `Titular: ${selected.accountName}\n` : ""
        }${selected.accountNumber ? `Cuenta: ${selected.accountNumber}\n` : ""}Escanea el QR y envía tu comprobante.`,
        instruccionParaAsistente:
          "El canal enviará la foto del QR. Pide al cliente que envíe el comprobante por este chat; un operador verifica el pago. Nunca confirmes el pago sin comprobante verificado.",
      };
    } catch (error: any) {
      console.error("[Tool: enviar_qr_pago] Error:", error);
      return { error: `No se pudo preparar el QR de pago: ${error.message}` };
    }
  },
};
