# WhatsApp y worker

TropiGO tiene dos canales posibles. El modo actual es **Baileys (QR) en Render**;
Meta Cloud API queda como opción oficial cuando se carguen las credenciales.

| Modo | Dónde corre | Cuándo usarlo |
|---|---|---|
| Baileys / QR | Worker en Render (`src/worker/index.ts`) | Modo actual, sin depender de Meta. |
| Meta Cloud API | Webhook en Vercel (`/api/channels/whatsapp/webhook`) | Producción estable, sin QR. |

## Worker Baileys

- Servicio: `https://tropigo-whatsapp-worker.onrender.com`
- Número conectado: `+591 57770679`
- Sesión: `Channel.settingsJson` en Supabase (`WHATSAPP_SESSION_PERSIST=true`).
- Proceso: socket de Baileys + agente de IA + servidor HTTP de salud/envío.
- El worker llama a `runAgentChat` directamente; no depende de Vercel para
  responder por WhatsApp.

### Endpoints

| Método | Ruta | Auth | Uso |
|---|---|---|---|
| `POST` | `/send-message` o `/api/send` | `x-worker-secret` | Enviar texto o botones. |
| `GET` | `/qr?key=...` | `WORKER_SECRET` en producción | Ver el QR de vinculación. |
| `GET` | `/health`, `/`, `/healthz` | Pública | Estado del worker. |

Body de `/send-message`:

```json
{
  "phone": "+59177769199",
  "text": "Hola",
  "buttons": [{ "id": "opcion_1", "title": "Ver catálogo" }]
}
```

Respuesta: `{ "success": true, "id": "..." }` o
`{ "success": false, "error": "..." }`.

`/health` devuelve, entre otros:

- `baileysConnected`, `socketState`, `connectedPhone`
- `reconnectAttempts`, `lastDisconnectCode`
- `lastInboundAt`, `lastOutboundAt`, `lastAckAt`
- `hasQr`, `qrGeneratedAt`
- `commit` (SHA corto de Render)
- `queuedChats`, `pendingButtonFallbacks`

### Variables clave

| Variable | Uso |
|---|---|
| `WHATSAPP_PROVIDER` | `BAILEYS_QR` (worker activo) o `META_CLOUD_API` (worker idle). |
| `WORKER_URL` | URL pública del worker. |
| `WORKER_SECRET` | Debe ser **idéntico** en Render y Vercel. |
| `WHATSAPP_SESSION_PERSIST` | `true` para guardar la sesión en Supabase. |
| `WHATSAPP_SESSION_DIR` | Ruta local de la sesión (`./data/whatsapp_session`). |
| `WHATSAPP_BATCH_DELAY_MS` | Agrupación de mensajes seguidos (2500 ms). |
| `AI_AUTO_RESUME_SECONDS` | Reanudación de la IA (17 s). |

## Flujo de un mensaje

### Entrante (Baileys)

1. El socket recibe el mensaje.
2. Se normaliza (texto, audio, imagen, QR, ubicación, botones/encuesta).
3. Se agrupa con los mensajes seguidos del mismo cliente.
4. Se resuelve el cliente por teléfono/LID y se guarda `Customer.whatsappLid`.
5. Se llama a `runAgentChat` con el contexto (memoria, fidelidad, ubicación).
6. El agente responde y el worker envía por Baileys.
7. Se guarda `Message` con `mediaUrl` si hubo adjunto.

### Entrante (Meta)

1. Meta llama al webhook de Vercel.
2. Se valida la firma y se normaliza el evento.
3. Se ejecuta el mismo agente y se guarda el mensaje.
4. La respuesta sale por el adaptador de Meta.

### Saliente en frío (notificaciones)

1. La web llama a `POST /send-message` con `x-worker-secret`.
2. El worker resuelve el destinatario:
   1. `Customer.whatsappLid` si existe.
   2. `sock.onWhatsApp(phone)` (USync, timeout ~5 s).
   3. JID telefónico clásico `591XXXXXXXX@s.whatsapp.net`.
3. Si no hay JID válido, responde `400`.
4. Al enviar, actualiza `lastOutboundAt`.

> **LID:** WhatsApp migró muchas cuentas a identificadores LID. Enviar siempre al
> JID telefónico produce `bad-request`. El fix está en `b26b1ab` y vive en
> `src/worker/index.ts` (`resolveOutboundJid`).

## Reglas operativas

- **Un solo worker activo.** Si el worker local y el de Render están conectados
  al mismo número, WhatsApp cierra una sesión (código 440) y pueden duplicarse
  respuestas.
- `npm run dev` **no** levanta el worker. Para forzarlo:
  `ALLOW_LOCAL_WORKER=true npm run dev:full`.
- No envíes códigos de verificación al propio número del bot: Baileys rechaza el
  autoenvío. Verifica números de clientes/trabajadores, no el del worker.
- El QR no debe ser público: en producción `/qr` exige `?key=WORKER_SECRET`.
- Si Render duerme, el keep-alive lo despierta; el primer mensaje puede tardar.

## Keep-alive 24/7

- `.github/workflows/keep-worker-awake.yml` hace ping a `/health` cada 5 minutos.
- GitHub puede retrasar los cron; se recomienda un monitor externo gratuito
  (cron-job.org/UptimeRobot) cada 5 minutos.
- Guía detallada: [`whatsapp-24-7.md`](whatsapp-24-7.md).

## Verificación de cuentas

- Código de 6 dígitos, vence en 10 minutos, máximo 5 intentos, reenvío cada 45 s.
- Solo se guarda el hash (`PhoneVerification`).
- APIs: `/api/public/account/verify/start` y `/confirm`.
- Si `start` responde `sent: false`, revisar en este orden:
  1. `WORKER_SECRET` igual en Render y Vercel.
  2. Worker conectado (`/health` → `baileysConnected: true`).
  3. Número de destino distinto al número del bot.
  4. LID resuelto.

## Diagnóstico

| Síntoma | Causa | Acción |
|---|---|---|
| `401 No autorizado` | `WORKER_SECRET` distinto o ausente | Igualar en Render/Vercel; en producción es obligatorio. |
| `503 no conectado` | Worker sin sesión o reiniciando | Abrir `/health`, revisar QR y logs. |
| `400 Teléfono inválido` | Número mal formado | Usar E.164 (`+591...`). |
| `bad-request` | LID no resuelto | Verificar `Customer.whatsappLid` y `resolveOutboundJid`. |
| QR no aparece | Ya conectado o worker caído | `/health` → `baileysConnected`, `hasQr`. |
| Sesión 440 | Dos workers con el mismo número | Apagar uno; dejar solo Render. |
| Mensajes duplicados | Dos workers o reintentos | Revisar procesos y `clientRequestId`. |
| No llegan mensajes | Sesión caída o número bloqueado | Revisar logs, reconectar escaneando QR. |
| `#botones` no responde | Worker caído o número sin soporte | Probar `#fotos`; revisar `/health`. |

## Guías detalladas

- Meta Cloud API: [`whatsapp-meta.md`](whatsapp-meta.md).
- Disponibilidad 24/7: [`whatsapp-24-7.md`](whatsapp-24-7.md).
- Código: `src/worker/index.ts`, `src/lib/whatsapp/`, `src/lib/accounts/verification.ts`.
