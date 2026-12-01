import { prisma } from "../../prisma";
import { getLoyaltySummary } from "../../loyalty/service";
import { OrderToolContext } from "../../orders/order-service";
import { IAssistantTool } from "./types";

function cleanName(value: unknown): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .replace(/[^\p{L}\p{N}\s.'-]/gu, "")
    .trim()
    .slice(0, 40);
}

/**
 * Guarda el nombre o alias que el cliente eligió para su tarjeta de fidelidad
 * y devuelve los datos para que el canal envíe el QR como imagen.
 */
export const loyaltyNameTool: IAssistantTool = {
  name: "registrar_nombre_fidelidad",
  description:
    "Guarda el nombre o alias que el cliente quiere que aparezca en su tarjeta de fidelidad y prepara el envío de su QR personal como imagen. " +
    "Úsala justo después de preguntarle cómo quiere aparecer en la tarjeta. Nunca envíes el enlace de la tarjeta: el QR va como foto.",
  parameters: {
    type: "object",
    properties: {
      nombre: {
        type: "string",
        description: "Nombre o alias del cliente para la tarjeta (2 a 40 caracteres).",
      },
    },
    required: ["nombre"],
  },
  async execute(
    args: { nombre?: string },
    context?: OrderToolContext
  ) {
    try {
      if (!context?.customerId) {
        return {
          error:
            "No pude identificar al cliente de esta conversación. Pídele que escriba desde su WhatsApp registrado.",
        };
      }

      const nombre = cleanName(args?.nombre);
      if (nombre.length < 2) {
        return {
          error:
            "El nombre es demasiado corto. Pide un nombre o alias de al menos 2 letras.",
        };
      }

      await prisma.customer.update({
        where: { id: context.customerId },
        data: { name: nombre },
      });

      const summary = await getLoyaltySummary(context.customerId);

      return {
        enviarQrFidelidad: true,
        nombre,
        codigo: summary.code,
        imageUrl: `/api/public/loyalty-qr/${summary.code}`,
        sellos: summary.stamps,
        sellosParaPremio: summary.stampsNeeded,
        premioDisponible: summary.rewardAvailable,
        premioDescripcion: summary.rewardDescription,
        programaActivo: summary.programEnabled,
        mensaje: `🎁 *Tarjeta de ${nombre}*\nCódigo ${summary.code} · ${summary.stamps}/${summary.stampsNeeded} sellos`,
        instruccionParaAsistente:
          "El canal enviará la imagen del QR. Confirma en una frase y explica que cada pedido entregado suma 1 sello digital. " +
          "No envíes enlaces ni URLs: el cliente ya recibe su QR como imagen.",
      };
    } catch (error: any) {
      console.error("[Tool: registrar_nombre_fidelidad] Error:", error);
      return {
        error: `No se pudo guardar el nombre en la tarjeta: ${error.message}`,
      };
    }
  },
};
