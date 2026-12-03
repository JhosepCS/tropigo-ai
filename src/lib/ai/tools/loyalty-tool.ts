import { IAssistantTool } from "./types";
import { OrderToolContext } from "../../orders/order-service";
import { getLoyaltySummary } from "../../loyalty/service";
import { getLoyaltyPrizesForTier } from "../../loyalty/prizes";

/**
 * Consulta la tarjeta de fidelidad del cliente de la conversación actual.
 * Nunca acepta un customerId por argumento: el contexto del canal es la
 * única fuente de identidad, para no filtrar datos entre clientes.
 */
export const loyaltyTool: IAssistantTool = {
  name: "consultar_mi_fidelidad",
  description:
    "Consulta los sellos, pedidos entregados, carreras finalizadas, si la tarjeta está completa para girar la ruleta de premios, el catálogo de premios y el QR de la tarjeta de fidelidad del cliente de esta conversación. " +
    "Úsala cuando el cliente pregunte cuántos sellos tiene, cuántos pedidos o carreras le faltan, qué premios hay, si ya puede girar la ruleta o cómo funciona la tarjeta. " +
    "No revela información de otros clientes. Nunca devuelvas enlaces: el QR se envía como imagen.",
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
            "No se pudo identificar al cliente de esta conversación. Pídele que escriba desde su WhatsApp registrado.",
        };
      }

      const summary = await getLoyaltySummary(context.customerId);
      const missingFirst = summary.missingForFirstReward;
      const missingFull = summary.missingForReward;
      const missingLabel = summary.countRides
        ? (count: number) => `${count} pedido(s) o carrera(s)`
        : (count: number) => `${count} pedido(s)`;
      const nextWheelLabel = summary.firstRewardAvailable
        ? `tu primera ruleta ya está disponible (servicio ${summary.firstPrizeAt})`
        : summary.firstWheelClaimed
        ? `la ruleta final en el servicio ${summary.stampsNeeded}`
        : `la primera ruleta en el servicio ${summary.firstStampsNeeded}`;

      return {
        cliente: summary.customerName,
        codigo: summary.code,
        sellos: summary.stamps,
        sellosParaRuletaFinal: summary.stampsNeeded,
        sellosParaPrimeraRuleta: summary.firstStampsNeeded,
        primeraRuletaEnElServicio: summary.firstPrizeAt,
        ruletaFinalEnElServicio: summary.stampsRequired,
        primeraRuletaYaGirada: summary.firstWheelClaimed,
        primeraRuletaDisponible: summary.firstRewardAvailable,
        sellosFaltantesPrimeraRuleta: missingFirst,
        sellosFaltantesRuletaFinal: missingFull,
        premioDisponible: summary.rewardAvailable,
        premioDescripcion: summary.rewardDescription,
        premiosPrimeraRuleta: getLoyaltyPrizesForTier("FIRST").map(
          (prize) => prize.title
        ),
        premiosRuletaFinal: getLoyaltyPrizesForTier("FULL").map(
          (prize) => prize.title
        ),
        premiosCanjeados: summary.rewardsRedeemed,
        totalSellosGanados: summary.totalEarned,
        pedidosEntregados: summary.completedOrders,
        carrerasFinalizadas: summary.completedRides,
        carrerasSolicitadas: summary.requestedRides,
        carrerasSumanSellos: summary.countRides,
        proximoPremioEnElNumero: summary.nextRewardAtNumber,
        programaActivo: summary.programEnabled,
        necesitaNombre: /^Cliente WhatsApp/i.test(summary.customerName),
        mensaje: !summary.programEnabled
          ? "El programa de fidelidad está temporalmente pausado; tus sellos se conservan."
          : summary.rewardAvailable
          ? "¡Completaste tu tarjeta! Abre tu tarjeta digital y gira la ruleta final para ganar un premio."
          : summary.firstRewardAvailable
          ? `¡Llegaste al servicio ${summary.firstPrizeAt}! Ya puedes girar tu primera ruleta desde tu tarjeta digital. Tus sellos se mantienen para la ruleta final.`
          : summary.firstWheelClaimed
          ? `Tienes ${summary.stamps} de ${summary.stampsNeeded} sellos. Te faltan ${missingLabel(missingFull)} para la ruleta final en el servicio ${summary.stampsNeeded}.`
          : `Tienes ${summary.stamps} de ${summary.firstStampsNeeded} sellos. Te faltan ${missingLabel(missingFirst)} para tu primera ruleta en el servicio ${summary.firstStampsNeeded}; después sigues hasta el servicio ${summary.stampsNeeded} para la ruleta final.`,
        detalle: `Llevas ${summary.completedOrders} pedido(s) entregado(s) y ${summary.completedRides} carrera(s) finalizada(s). ${
          summary.countRides
            ? "Las carreras finalizadas también suman sellos."
            : "Las carreras se muestran como dato adicional, pero no suman sellos en este momento."
        }`,
        instruccionParaAsistente:
          "Explica los números exactos que devuelve la herramienta. Hay dos ruletas: una primera en el servicio " +
          `${summary.firstPrizeAt} (no reinicia sellos) y la final en el servicio ${summary.stampsRequired} (reinicia la tarjeta). ` +
          "No inventes sellos ni prometas premios que no confirme. Si pregunta qué premios hay, menciona 2 o 3 ejemplos de premiosPrimeraRuleta o premiosRuletaFinal y dile que el catálogo completo se ve en su tarjeta digital. " +
          "Nunca envíes enlaces ni URLs. Si el cliente pide su tarjeta o su QR, usa enviar_qr_fidelidad: el QR llega como imagen. " +
          (summary.firstRewardAvailable
            ? "Su primera ruleta ya está disponible: invítalo a abrir su tarjeta digital y girarla. "
            : "") +
          (summary.rewardAvailable
            ? "Su ruleta final ya está disponible: invítalo a abrir su tarjeta digital y girarla. "
            : "") +
          (summary.programEnabled
            ? "Si necesitaNombre es true, pregúntale una sola vez cómo quiere aparecer en la tarjeta (nombre o alias) y luego usa registrar_nombre_fidelidad. "
            : "El programa está pausado: avísale que sus sellos se conservan. ") +
          "Explica que los sellos son digitales: cada pedido entregado suma 1 sello y se muestran al escanear su QR en caja" +
          (summary.countRides ? ", y cada carrera finalizada también suma 1 sello." : "."),
      };
    } catch (error: any) {
      console.error("[Tool: consultar_mi_fidelidad] Error:", error);
      return {
        error: `No se pudo consultar la tarjeta de fidelidad: ${error.message}`,
      };
    }
  },
};
