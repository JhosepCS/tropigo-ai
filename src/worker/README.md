# src/worker — WhatsApp Baileys

Proceso persistente que corre en Render. Mantiene la sesión de WhatsApp, recibe
mensajes, ejecuta el agente de IA y expone un pequeño servidor HTTP.

## Arranque

```bash
npm run start:worker   # producción
npm run dev:worker     # desarrollo (watch)
```

En local, solo si el worker de Render está apagado. Dos workers con el mismo
número provocan el conflicto 440.

## Endpoints

| Método | Ruta | Auth | Uso |
|---|---|---|---|
| `POST` | `/send-message` o `/api/send` | `x-worker-secret` | Enviar texto/botones. |
| `GET` | `/qr?key=...` | `WORKER_SECRET` en producción | QR de vinculación. |
| `GET` | `/health`, `/`, `/healthz` | Pública | Estado. |

`/health` reporta `baileysConnected`, `connectedPhone`, `lastInboundAt`,
`lastOutboundAt`, `lastAckAt`, `hasQr`, `commit`, `queuedChats`, entre otros.

## Flujo

1. `BaileysAdapter` abre el socket y guarda la sesión en Supabase si
   `WHATSAPP_SESSION_PERSIST=true`.
2. Los mensajes entrantes se normalizan y se agrupan
   (`WHATSAPP_BATCH_DELAY_MS`).
3. Se resuelve el cliente por teléfono/LID y se guarda `Customer.whatsappLid`.
4. Se llama a `runAgentChat` (`src/lib/ai/agent.ts`) con memoria, fidelidad y
   ubicación.
5. La respuesta sale por Baileys y se guarda como `Message`.

## Envío en frío y LID

`resolveOutboundJid` intenta, en orden:

1. `Customer.whatsappLid`.
2. `sock.onWhatsApp(phone)` (USync, timeout ~5 s).
3. JID telefónico clásico `591XXXXXXXX@s.whatsapp.net`.

Si WhatsApp migró la cuenta a LID, el JID telefónico devuelve `bad-request`.
No elimines este orden sin probar con una cuenta LID real.

## Variables

`WHATSAPP_PROVIDER`, `WORKER_URL`, `WORKER_SECRET`,
`WHATSAPP_SESSION_PERSIST`, `WHATSAPP_SESSION_DIR`,
`WHATSAPP_BATCH_DELAY_MS`, `AI_AUTO_RESUME_SECONDS`, `DATABASE_URL`,
`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `APP_URL`.

## Diagnóstico

- Escribir `#botones` en el chat prueba 4 formatos de botones.
- Escribir `#fotos` envía la tarjeta del catálogo.
- Revisar `/health` antes de tocar código.
- Si el QR no aparece, puede estar conectado o el socket caído.
- Los logs de Render muestran reconexiones y errores de sesión.

## Reglas

- No envíes códigos de verificación al propio número del bot: Baileys rechaza el
  autoenvío.
- No expongas `/qr` sin secreto en producción.
- No cambies el contrato de `/send-message` sin actualizar
  `src/lib/whatsapp/`.
- No agregues un segundo worker ni un segundo socket.
- No dupliques la lógica del agente: el worker y el webhook Meta deben usar el
  mismo `runAgentChat`.

## Refactor pendiente

`index.ts` tiene ~3.000 líneas. El plan para dividirlo en `http-server.ts`,
`baileys/`, `handlers/` y `agent.ts` está en
`docs/planes/refactor-modular.md`. No lo hagas “de paso”.
