const http = require("node:http");
const path = require("node:path");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const PORT = 3999;

const STATUS_LABEL = {
  connected: "Conectado",
  scanning_qr: "Esperando escaneo del QR",
  disconnected: "Worker desconectado",
  logged_out: "Sesión cerrada",
};

function page({ qrCode, status, phone }) {
  const connected = status === "connected";
  const body = qrCode
    ? `<img src="${qrCode}" alt="QR WhatsApp" style="border:12px solid #fff;border-radius:24px;width:320px;height:320px;box-shadow:0 18px 45px rgba(0,0,0,.45)" />
       <p style="color:#A7F3D0;font-weight:700;margin:18px 0 0">El QR se renueva solo cada pocos segundos</p>`
    : connected
      ? `<div style="font-size:64px">✅</div><h2 style="margin:8px 0">WhatsApp conectado</h2><p style="color:#A7F3D0">${phone || "Número vinculado"}</p>`
      : `<div style="font-size:64px">📲</div><h2 style="margin:8px 0">Sin QR por ahora</h2><p style="color:#CBD5E1">${STATUS_LABEL[status] || "Reconectando…"}</p>`;

  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta http-equiv="refresh" content="3" />
    <title>TropiGO · Vincular WhatsApp</title></head>
    <body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 30% 10%, #573B59 0%, #402B42 55%, #2A1B2C 100%);font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#fff;padding:24px;box-sizing:border-box">
      <div style="background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:32px;padding:34px;max-width:520px;text-align:center;backdrop-filter:blur(10px);box-shadow:0 30px 80px rgba(0,0,0,.45)">
        <div style="display:inline-flex;align-items:center;gap:10px;background:#F5C22B;color:#402B42;font-weight:900;border-radius:999px;padding:8px 16px;font-size:13px;letter-spacing:.04em">🌴 TROPIGO · WHATSAPP</div>
        <h1 style="margin:20px 0 6px;font-size:26px">Vincular TropiBot</h1>
        <p style="color:#E9DDEA;font-size:14px;line-height:1.55;margin:0 0 22px">
          Abre WhatsApp en tu celular con el número <strong>+591 57770679</strong><br/>
          Menú ⋮ → <strong>Dispositivos vinculados</strong> → <strong>Vincular un dispositivo</strong>
        </p>
        ${body}
        <div style="margin-top:22px;font-size:12px;color:#D8C9D9">Estado: <strong>${STATUS_LABEL[status] || status}</strong>${phone ? ` · ${phone}` : ""}</div>
      </div>
    </body></html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const wp = await prisma.channel.findUnique({ where: { type: "whatsapp" } });
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(
      page({
        qrCode: wp?.qrCode || null,
        status: wp?.status || "disconnected",
        phone: wp?.phone || null,
      })
    );
  } catch (error) {
    res.writeHead(500, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(`<pre style="color:#fff;background:#402B42;padding:20px">${String(error.message || error)}</pre>`);
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`QR live listo en http://127.0.0.1:${PORT}`);
});
