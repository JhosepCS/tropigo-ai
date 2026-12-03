import { getLoyaltyCardByCode, getLoyaltySummary } from "./service";
import { extractLoyaltyCode } from "./code";
import { getLoyaltyPrizesForTier, LoyaltyPrizeTier } from "./prizes";

function prizeTitles(tier: LoyaltyPrizeTier): string {
  return getLoyaltyPrizesForTier(tier)
    .map((prize) => prize.title)
    .join(", ");
}

/**
 * Convierte una tarjeta de fidelidad en un bloque de contexto legible para la
 * IA. Se usa cuando el cliente envía una foto de su QR o escribe su código.
 * Nunca incluye teléfono ni datos de contacto.
 */
export async function buildLoyaltyCardPrompt(
  code: string
): Promise<string | null> {
  const normalized = extractLoyaltyCode(code);
  if (!normalized) return null;

  const card = await getLoyaltyCardByCode(normalized);
  if (!card) {
    return [
      "[TARJETA DE FIDELIDAD DETECTADA]",
      `Código: ${normalized}`,
      "La tarjeta no existe o no está activa.",
      "Instrucción: pide al cliente que verifique el código o que consulte desde su WhatsApp registrado.",
    ].join("\n");
  }

  return [
    "[TARJETA DE FIDELIDAD DETECTADA EN EL QR/CÓDIGO]",
    `Código: ${card.code}`,
    `Titular: ${card.displayName}`,
    `Nivel: ${card.levelEmoji} ${card.levelLabel}${
      card.nextLevelAt ? ` (próximo nivel a los ${card.nextLevelAt} servicios)` : " (nivel máximo)"
    }`,
    `Sellos: ${card.stamps} de ${card.stampsNeeded}`,
    `Primera ruleta: servicio ${card.firstPrizeAt} (${card.firstWheelClaimed ? "ya girada" : card.firstRewardAvailable ? "disponible" : `faltan ${card.missingForFirstReward} sello(s)`})`,
    `Ruleta final: servicio ${card.stampsRequired} (${card.rewardAvailable ? "disponible" : `faltan ${card.missingForReward} sello(s)`})`,
    `Premios de la primera ruleta: ${prizeTitles("FIRST")}`,
    `Premios de la ruleta final: ${prizeTitles("FULL")}`,
    `Sellos faltantes para la ruleta final: ${card.missingForReward}`,
    `Tarjeta completa para girar la ruleta final: ${card.canSpin ? "SÍ" : "NO"}`,
    `Premios pendientes: ${
      card.prizeClaims.length > 0
        ? card.prizeClaims
            .map((claim) => `${claim.title} (${claim.claimCode})`)
            .join(", ")
        : "ninguno"
    }`,
    `Premio configurado: ${card.settings.rewardDescription}`,
    `Pedidos entregados: ${card.completedOrders}`,
    `Carreras finalizadas: ${card.completedRides}`,
    `Carreras suman sellos: ${card.countRides ? "SÍ" : "NO"}`,
    `Sellos por servicio: ${card.stampsPerEvent}${
      card.doubleStampsActive ? " (promoción de sellos dobles activa)" : ""
    }`,
    `Próximo premio en el número: ${card.nextRewardAtNumber}`,
    "Instrucción: explica estos datos exactos al cliente. No inventes sellos ni premios. Hay dos ruletas: la primera en el servicio " +
      `${card.firstPrizeAt} (no reinicia los sellos) y la final en el servicio ${card.stampsRequired} (reinicia la tarjeta). ` +
      "Si alguna ruleta está disponible, dile que abra su tarjeta digital y la gire para ganar su premio. Si ya tiene premios pendientes, recuérdale que se aplican solos en su próximo pedido o carrera compatible. Si pregunta qué premios hay, menciona 2 o 3 ejemplos y dile que el catálogo completo se ve en su tarjeta digital. La tarjeta es digital: los sellos se ven al escanear el QR en caja. Si pide su QR usa enviar_qr_fidelidad (llega como imagen). Nunca envíes enlaces ni URLs.",
  ].join("\n");
}

/**
 * Contexto proactivo de fidelidad para el cliente identificado en el canal.
 * Permite que la IA salude mencionando su nivel y sus sellos sin que el
 * cliente tenga que preguntar.
 */
export async function buildCustomerLoyaltyPrompt(
  customerId: string
): Promise<string | null> {
  try {
    const summary = await getLoyaltySummary(customerId);
    if (!summary.programEnabled) return null;

    const lines = [
      "[CONTEXTO DE FIDELIDAD DEL CLIENTE ACTUAL]",
      `Código: ${summary.code}`,
      `Nivel: ${summary.levelEmoji} ${summary.levelLabel}`,
      `Sellos: ${summary.stamps} de ${summary.stampsNeeded} (${summary.progressPercent}% de la tarjeta)`,
      `Primera ruleta en el servicio: ${summary.firstPrizeAt} (${
        summary.firstWheelClaimed
          ? "ya girada"
          : summary.firstRewardAvailable
          ? "disponible"
          : `faltan ${summary.missingForFirstReward} sello(s)`
      })`,
      `Ruleta final en el servicio: ${summary.stampsRequired} (${
        summary.rewardAvailable
          ? "disponible"
          : `faltan ${summary.missingForReward} sello(s)`
      })`,
      `Tarjeta completa para girar la ruleta final: ${summary.rewardAvailable ? "SÍ" : "NO"}`,
      `Sellos faltantes para la ruleta final: ${summary.missingForReward}`,
      `Premios de la primera ruleta: ${prizeTitles("FIRST")}`,
      `Premios de la ruleta final: ${prizeTitles("FULL")}`,
      `Pedidos entregados: ${summary.completedOrders}`,
      `Carreras finalizadas: ${summary.completedRides}`,
      `Premio: ${summary.rewardDescription}`,
    ];

    if (summary.doubleStampsActive) {
      lines.push(
        "Promoción activa: cada pedido entregado o carrera finalizada suma 2 sellos."
      );
    }

    if (summary.rewardAvailable) {
      lines.push(
        "Instrucción proactiva: felicita al cliente y dile que su tarjeta está completa. Invítalo a abrir su tarjeta digital y girar la ruleta final para ganar un premio."
      );
    } else if (summary.firstRewardAvailable) {
      lines.push(
        `Instrucción proactiva: felicítalo porque llegó al servicio ${summary.firstPrizeAt}. Dile que puede girar su primera ruleta desde su tarjeta digital y que sus sellos se mantienen para la ruleta final.`
      );
    } else if (!summary.firstWheelClaimed && summary.missingForFirstReward <= 2) {
      lines.push(
        `Instrucción proactiva: dile que está muy cerca de su primera ruleta, le faltan ${summary.missingForFirstReward} sello(s) para el servicio ${summary.firstStampsNeeded}.`
      );
    } else if (summary.missingForReward <= 2) {
      lines.push(
        `Instrucción proactiva: dile que está muy cerca de la ruleta final, le faltan ${summary.missingForReward} sello(s).`
      );
    } else {
      lines.push(
        "Instrucción: puedes mencionar su nivel y sellos de forma breve y natural, sin saturar la conversación."
      );
    }

    lines.push(
      "No inventes sellos, niveles ni premios distintos a estos datos.",
      "Si pregunta qué premios hay, menciona 2 o 3 ejemplos y dile que el catálogo completo se ve en su tarjeta digital.",
      "La tarjeta es digital: cada pedido entregado suma 1 sello y se muestran al escanear su QR personal en caja. Si pide su tarjeta o QR usa enviar_qr_fidelidad (imagen); nunca envíes enlaces ni URLs.",
      "Si aún no tiene nombre en la tarjeta, ofrécele personalizarla una sola vez con registrar_nombre_fidelidad."
    );

    return lines.join("\n");
  } catch (error) {
    console.error("[LoyaltyPrompt] Error al construir contexto:", error);
    return null;
  }
}
