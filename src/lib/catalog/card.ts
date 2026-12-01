import sharp from "sharp";

export type CatalogCardItem = {
  nombre: string;
  precio: string;
  comercio?: string | null;
};

function escapeXml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncate(value: string, max: number): string {
  const clean = String(value ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

/**
 * Genera una tarjeta PNG del menú para enviarla por WhatsApp cuando los
 * productos todavía no tienen fotos cargadas. Así el cliente siempre recibe
 * una imagen real y no solo texto.
 */
export async function renderCatalogCard(
  items: CatalogCardItem[],
  options: { businessName?: string; subtitle?: string } = {}
): Promise<Buffer> {
  const list = (items || []).filter((item) => item?.nombre?.trim()).slice(0, 8);
  const width = 1080;
  const rowHeight = 108;
  const headerHeight = 268;
  const footerHeight = 126;
  const height = headerHeight + Math.max(1, list.length) * rowHeight + footerHeight;

  const business = escapeXml(options.businessName || "TropiGO");
  const subtitle = escapeXml(
    options.subtitle || "Catálogo de hoy · precios en Bs."
  );

  const rows = list
    .map((item, index) => {
      const y = headerHeight + index * rowHeight;
      const name = escapeXml(truncate(item.nombre, 32));
      const price = escapeXml(truncate(item.precio, 14));
      const merchant = item.comercio
        ? escapeXml(truncate(item.comercio, 34))
        : "";
      const background = index % 2 === 0 ? "#10493a" : "#0d3f32";
      return `
        <g>
          <rect x="48" y="${y + 8}" width="${width - 96}" height="${
            rowHeight - 16
          }" rx="18" fill="${background}" />
          <text x="84" y="${y + 54}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="36" font-weight="bold" fill="#f8fafc">${name}</text>
          ${
            merchant
              ? `<text x="84" y="${y + 86}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="24" fill="#a7f3d0">${merchant}</text>`
              : ""
          }
          <text x="${width - 90}" y="${y + 58}" text-anchor="end" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="34" font-weight="bold" fill="#fde68a">${price}</text>
        </g>`;
    })
    .join("\n");

  const emptyRow = `
    <g>
      <rect x="48" y="${headerHeight + 8}" width="${width - 96}" height="${
        rowHeight - 16
      }" rx="18" fill="#10493a" />
      <text x="84" y="${headerHeight + 62}" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="32" fill="#f8fafc">Escríbenos para ver el menú completo</text>
    </g>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0b3b2e" />
        <stop offset="100%" stop-color="#062a21" />
      </linearGradient>
      <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#10b981" />
        <stop offset="100%" stop-color="#f59e0b" />
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#bg)" />
    <rect x="0" y="0" width="${width}" height="14" fill="url(#accent)" />
    <text x="60" y="112" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="58" font-weight="bold" fill="#ffffff">${business}</text>
    <text x="60" y="166" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="34" fill="#a7f3d0">${subtitle}</text>
    <text x="60" y="222" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="26" fill="#fde68a">Delivery · Mandados · Mototaxi</text>
    <rect x="60" y="240" width="${width - 120}" height="4" rx="2" fill="#134e4a" />
    ${rows || emptyRow}
    <text x="${width / 2}" y="${
      height - 52
    }" text-anchor="middle" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="28" fill="#ccfbf1">Pide por WhatsApp · Ivirgarzama</text>
  </svg>`;

  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}
