const FALLBACK_APP_URL = "https://tropigo-ai.vercel.app";

function isLocalHost(host: string): boolean {
  return /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?$/i.test(host);
}

/**
 * URL pública de la aplicación. Se usa para construir enlaces de pago,
 * seguimiento, tarjetas de fidelidad y el QR.
 *
 * Un QR con "localhost" no abre nada en el teléfono del cliente, así que en
 * producción se descarta y se usa el dominio público. También se asegura el
 * protocolo https para que WhatsApp no lo trate como texto plano.
 */
export function getAppUrl(): string {
  const configured = (
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    ""
  ).trim();
  const candidate = configured || FALLBACK_APP_URL;
  const withProtocol = /^https?:\/\//i.test(candidate)
    ? candidate
    : `https://${candidate}`;
  const cleaned = withProtocol.replace(/\/+$/, "");

  try {
    const url = new URL(cleaned);
    const hosted =
      process.env.NODE_ENV === "production" ||
      Boolean(process.env.VERCEL) ||
      Boolean(process.env.RENDER);
    if (isLocalHost(url.host) && hosted) {
      return FALLBACK_APP_URL;
    }
    return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return FALLBACK_APP_URL;
  }
}
