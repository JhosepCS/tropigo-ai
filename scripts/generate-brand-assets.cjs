/**
 * Genera la imagen de vista previa para WhatsApp/Open Graph y los iconos PWA.
 * Uso: node scripts/generate-brand-assets.cjs
 */
const sharp = require("sharp");
const path = require("node:path");
const fs = require("node:fs");

const root = path.join(__dirname, "..");
const publicDir = path.join(root, "public");
const iconsDir = path.join(publicDir, "icons");
fs.mkdirSync(iconsDir, { recursive: true });

const W = 1200;
const H = 630;

const svg = `
<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#280119"/>
      <stop offset="0.55" stop-color="#3b0727"/>
      <stop offset="1" stop-color="#1b2b1f"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.82" cy="0.18" r="0.7">
      <stop offset="0" stop-color="#16a34a" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#16a34a" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="0.12" cy="0.92" r="0.6">
      <stop offset="0" stop-color="#f97316" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#f97316" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <rect width="${W}" height="${H}" fill="url(#glow2)"/>

  <circle cx="1040" cy="110" r="190" fill="#16a34a" opacity="0.12"/>
  <circle cx="1105" cy="520" r="150" fill="#f97316" opacity="0.10"/>
  <circle cx="900" cy="590" r="70" fill="#facc15" opacity="0.12"/>

  <text x="80" y="352" font-family="Arial, Helvetica, sans-serif" font-size="132" font-weight="800" fill="#FFF7ED" letter-spacing="-3">TropiGO</text>
  <text x="84" y="424" font-family="Arial, Helvetica, sans-serif" font-size="42" font-weight="700" fill="#FDE68A">Delivery tropical, rápido y fresco</text>
  <text x="84" y="482" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="500" fill="#E9D5FF">Ivirgarzama · Trópico de Cochabamba</text>

  <rect x="84" y="528" width="470" height="56" rx="28" fill="#16a34a" opacity="0.95"/>
  <text x="112" y="565" font-family="Arial, Helvetica, sans-serif" font-size="25" font-weight="700" fill="#FFFFFF">Delivery · Mandados · Mototaxi</text>

  <text x="84" y="76" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="700" fill="#FDE68A" letter-spacing="2">PIDE POR WHATSAPP</text>
</svg>
`;

async function main() {
  const logo = path.join(publicDir, "avatar-tropigo.png");

  const logoBuffer = await sharp(logo)
    .resize(150, 150, { fit: "contain" })
    .png()
    .toBuffer();

  const base = await sharp(Buffer.from(svg)).png().toBuffer();

  const composed = await sharp(base)
    .composite([{ input: logoBuffer, left: 990, top: 360 }])
    .jpeg({ quality: 84, progressive: true, mozjpeg: true })
    .toBuffer();

  const ogPath = path.join(publicDir, "images", "og-tropigo.jpg");
  fs.writeFileSync(ogPath, composed);
  console.log("OG:", ogPath, Math.round(composed.length / 1024) + " KB");

  for (const size of [192, 512]) {
    const icon = await sharp(logo)
      .resize(size, size, { fit: "cover" })
      .png({ compressionLevel: 9 })
      .toBuffer();
    const iconPath = path.join(iconsDir, `icon-${size}.png`);
    fs.writeFileSync(iconPath, icon);
    console.log("ICON:", iconPath, Math.round(icon.length / 1024) + " KB");
  }

  const maskable = await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: { r: 40, g: 1, b: 25, alpha: 1 },
    },
  })
    .composite([
      {
        input: await sharp(logo)
          .resize(360, 360, { fit: "contain" })
          .png()
          .toBuffer(),
        left: 76,
        top: 76,
      },
    ])
    .png({ compressionLevel: 9 })
    .toBuffer();
  const maskablePath = path.join(iconsDir, "icon-maskable-512.png");
  fs.writeFileSync(maskablePath, maskable);
  console.log("ICON:", maskablePath, Math.round(maskable.length / 1024) + " KB");

  const apple = await sharp(logo)
    .resize(180, 180, { fit: "cover" })
    .png({ compressionLevel: 9 })
    .toBuffer();
  const applePath = path.join(publicDir, "apple-icon.png");
  fs.writeFileSync(applePath, apple);
  console.log("APPLE:", applePath, Math.round(apple.length / 1024) + " KB");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
