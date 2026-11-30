import { prisma } from "../../prisma";
import { IAssistantTool } from "./types";

/**
 * Envía una ubicación GPS real de WhatsApp (mapa interactivo).
 *
 * El canal es quien manda el mensaje: esta herramienta solo resuelve las
 * coordenadas confiables desde la base de datos. Nunca acepta lat/lng del
 * modelo, para evitar ubicaciones inventadas.
 */
export const sendLocationTool: IAssistantTool = {
  name: "enviar_ubicacion",
  description:
    "Envía al cliente una ubicación GPS real de WhatsApp con el mapa del local de TropiGO, la Plaza Principal de Ivirgarzama o un comercio. " +
    "Úsala cuando el cliente pregunte dónde están, cómo llegar, pida la ubicación del local o de un restaurante, o necesite el punto de recojo.",
  parameters: {
    type: "object",
    properties: {
      lugar: {
        type: "string",
        enum: ["negocio", "plaza", "comercio"],
        description:
          "'negocio' para el local de TropiGO, 'plaza' para la Plaza Principal (centro de delivery) o 'comercio' para un restaurante/tienda específico.",
      },
      comercio: {
        type: "string",
        description:
          "Nombre del comercio cuando lugar='comercio' (ej: 'Pollos Don Mario', 'Farmacia Bolivia').",
      },
    },
    required: ["lugar"],
  },
  async execute(args: { lugar?: string; comercio?: string }) {
    try {
      const lugar = String(args?.lugar || "negocio").toLowerCase();
      const business = await prisma.businessProfile.findFirst();

      if (lugar === "comercio") {
        const term = String(args?.comercio || "").trim();
        if (!term) {
          return {
            error:
              "Falta el nombre del comercio. Pide al cliente que confirme de qué restaurante o tienda quiere la ubicación.",
          };
        }

        const merchant = await prisma.merchant.findFirst({
          where: {
            OR: [
              { id: term },
              { name: { contains: term, mode: "insensitive" } },
            ],
          },
          select: {
            id: true,
            name: true,
            address: true,
            latitude: true,
            longitude: true,
            isOpen: true,
          },
        });

        if (!merchant) {
          return {
            error: `No encontré el comercio '${term}' en el catálogo oficial. Usa 'consultar_comercios_disponibles' para ver los nombres exactos.`,
          };
        }

        if (merchant.latitude == null || merchant.longitude == null) {
          return {
            error: `El comercio ${merchant.name} no tiene coordenadas GPS cargadas. Comparte su dirección: ${merchant.address || "consulta en el CRM"}.`,
          };
        }

        return {
          enviarUbicacion: true,
          ubicacion: {
            latitude: merchant.latitude,
            longitude: merchant.longitude,
            nombre: merchant.name.replace(/^\[DEMO\]\s*/i, ""),
            direccion: merchant.address || "Ivirgarzama, Cochabamba",
          },
          mensaje: `📍 *${merchant.name.replace(/^\[DEMO\]\s*/i, "")}* — ${merchant.address || "Ivirgarzama"}`,
          instruccionParaAsistente:
            "El canal enviará el mapa real. Acompaña con una frase breve de cómo llegar o qué referencia tomar.",
        };
      }

      const latitude = Number(business?.deliveryCenterLatitude);
      const longitude = Number(business?.deliveryCenterLongitude);

      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return {
          error:
            "El negocio todavía no tiene coordenadas GPS configuradas. Pide al cliente una referencia (barrio, calle o lugar conocido).",
        };
      }

      const esPlaza = lugar === "plaza";
      const nombre = esPlaza
        ? business?.deliveryCenterName || "Plaza Principal de Ivirgarzama"
        : business?.name || "TropiGO Ivirgarzama";
      const direccion = esPlaza
        ? "Centro de Ivirgarzama, Trópico de Cochabamba"
        : business?.address || "Ivirgarzama, Cochabamba";

      return {
        enviarUbicacion: true,
        ubicacion: {
          latitude,
          longitude,
          nombre,
          direccion,
        },
        mensaje: `📍 *${nombre}* — ${direccion}`,
        instruccionParaAsistente:
          "El canal enviará el mapa real. Añade una referencia breve (por ejemplo: 'frente a la plaza' o 'a media cuadra del mercado') y pregunta si necesita el delivery hasta su zona.",
      };
    } catch (error: any) {
      console.error("[Tool: enviar_ubicacion] Error:", error);
      return { error: `No se pudo obtener la ubicación: ${error.message}` };
    }
  },
};
