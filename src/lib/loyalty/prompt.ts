import { getLoyaltyCardByCode, getLoyaltySummary } from "./service";
import { extractLoyaltyCode } from "./code";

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
    `Sellos faltantes: ${card.missingForReward}`,
    `Tarjeta completa para girar la ruleta: ${card.canSpin ? "SÍ" : "NO"}`,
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
    "Instrucción: explica estos datos exactos al cliente. No inventes sellos ni premios. Si la tarjeta está completa, dile que abra su tarjeta digital y gire la ruleta para ganar su premio. Si ya tiene premios pendientes, recuérdale que se aplican solos en su próximo pedido o carrera compatible. La tarjeta es digital: los sellos se ven al escanear el QR en caja. Si pide su QR usa enviar_qr_fidelidad (llega como imagen). Nunca envíes enlaces ni URLs.",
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
      `Tarjeta completa para girar la ruleta: ${summary.rewardAvailable ? "SÍ" : "NO"}`,
      `Sellos faltantes para el premio: ${summary.missingForReward}`,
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
        "Instrucción proactiva: felicita al cliente y dile que su tarjeta está completa. Invítalo a abrir su tarjeta digital y girar la ruleta para ganar un premio."
      );
    } else if (summary.missingForReward <= 2) {
      lines.push(
        `Instrucción proactiva: dile que está muy cerca del premio, le faltan ${summary.missingForReward} sello(s).`
      );
    } else {
      lines.push(
        "Instrucción: puedes mencionar su nivel y sellos de forma breve y natural, sin saturar la conversación."
      );
    }

    lines.push(
      "No inventes sellos, niveles ni premios distintos a estos datos.",
      "La tarjeta es digital: cada pedido entregado suma 1 sello y se muestran al escanear su QR personal en caja. Si pide su tarjeta o QR usa enviar_qr_fidelidad (imagen); nunca envíes enlaces ni URLs.",
      "Si aún no tiene nombre en la tarjeta, ofrécele personalizarla una sola vez con registrar_nombre_fidelidad."
    );

    return lines.join("\n");
  } catch (error) {
    console.error("[LoyaltyPrompt] Error al construir contexto:", error);
    return null;
  }
}
