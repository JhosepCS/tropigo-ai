# AGENTS.md — Contexto oficial de TropiGO AI

Este archivo es la fuente de contexto para agentes de IA (OpenCode, Antigravity,
Claude Code, Cursor, etc.) que continúen este proyecto en otra PC.

## 1. Qué es este proyecto

TropiGO AI es un asistente inteligente de **delivery, mandados y mototaxi** para
Ivirgarzama (Trópico de Cochabamba, Bolivia). Atiende por **WhatsApp con worker
Baileys (QR) en Render** y por **chat web**, consulta datos reales del negocio,
cotiza pedidos, calcula tarifas, recuerda clientes y gestiona una tarjeta de
fidelidad con QR personal.

- **Panel:** Next.js 15 (App Router) + React 19 + Tailwind.
- **Base de datos:** PostgreSQL en Supabase (Prisma ORM).
- **IA:** Google Gemini (`gemini-3.1-flash-lite`) para texto, visión y audio.
- **Web:** Vercel (free).
- **WhatsApp actual:** worker Baileys (QR) en Render, sin depender de Meta Cloud
  API ni de servicios pagos.
- **WhatsApp oficial opcional:** Meta Cloud API (webhook en Vercel) para cuando
  se carguen credenciales oficiales.
- **Producción:** https://tropigo-ai.vercel.app
- **Repositorio:** https://github.com/JhosepCS/tropigo-ai

## 2. Estado actual (noviembre 2026)

- Login real funcionando. La contraseña admin está en `.env` (`ADMIN_PASSWORD`),
  no en el código ni en el README.
- Fidelidad implementada:
  - La tarjeta tiene **dos ruletas de premios**: la primera en el servicio 7 y
    la final en el servicio 11 (configurables). La primera no reinicia sellos;
    la final reinicia la tarjeta.
  - Un sello por pedido `ENTREGADO`.
  - Opcional: un sello por carrera de mototaxi `FINALIZADO`
    (`BusinessProfile.loyaltyCountRides`, activo por defecto).
  - QR personal por cliente con código `TGO-XXXXXXXX`.
  - La IA puede consultar la tarjeta por el WhatsApp del cliente
    (`consultar_mi_fidelidad`) o por el código/QR (`consultar_fidelidad_por_codigo`).
  - La IA lee QR desde fotos con `jsqr` + `sharp` y adjunta el contexto de la
    tarjeta al mensaje.
- Tarifas de mototaxi configurables desde **Ajustes** (mínimo absoluto 10 Bs.).
- Delivery por zonas configurable desde **Zonas**.
- Delivery por zona + distancia desde la **Plaza Principal de Ivirgarzama**:
  la tarifa de la zona se suma a un recargo por km adicional (2 km incluidos y
  2 Bs/km por defecto, configurable). Si el cliente comparte GPS normal o en
  tiempo real, se estima la ruta y el ETA. La última ubicación GPS se guarda en
  `Customer.savedLatitude/savedLongitude` + `lastLocationLabel` y la IA la
  reutiliza sin volver a pedirla.
- Comprobantes de pago por foto: Gemini Vision extrae monto, billetera,
  referencia y titular. El pago se verifica automáticamente solo si el monto y
  el titular/cuenta coinciden; si no, queda `PENDIENTE` para revisión manual.
- QR personal de cobro del repartidor en `Rider.paymentQrJson`, visible en
  `/pagar/[id]` cuando el pedido tiene rider asignado.
- Asignación automática de rider al pasar un pedido a `LISTO_RECOJO` si
  `BusinessProfile.autoAssignRiders` está activo. Se elige el rider activo y
  disponible con menos entregas; la asignación manual sigue disponible.
- Pagos digitales configurables desde **Ajustes → Pagos**: efectivo, QR Simple,
  Tigo Money, Altoke, Yape, ZAS y transferencia. El cliente paga en
  `/pagar/[id]`, reporta el pago y un operador lo verifica.
- Seguimiento en vivo en `/seguimiento/[id]` con mapa de Google sin API key.
  El repartidor activa “Compartir mi ubicación GPS” en su panel.
- Fidelidad mejorada: sellos dobles temporales, niveles Bronce/Plata/Oro,
  historial reciente y contexto proactivo para la IA.
- Webhook de Meta verificado. El canal está en `DISCONNECTED` hasta cargar las
  credenciales oficiales en **Canales**.
- Registro público de repartidores en `/registro/repartidor` (nombre, WhatsApp,
  vehículo, placa y QR de cobro opcional). Quedan `PENDIENTE_APROBACION` y se
  aprueban desde **CRM → Repartidores**. Desde el mismo CRM se pueden
  **apagar/encender**: apagar lo saca de turno sin suspenderlo, no recibe
  carreras nuevas y su enlace muestra “cuenta en pausa”. No se permite apagarlo
  si tiene carreras `ASIGNADO` o `EN_CAMINO`.
- Paneles de acceso rápido por token, sin correo ni contraseña:
  - `/repartidor/acceso/[token]`: pedidos de delivery y carreras de pasajero con
    botones de 1 toque (aceptar, estoy en el local, recogí el pedido, entregado;
    tomar carrera, iniciar y finalizar viaje), GPS en vivo y mapa inline con el
    vehículo correcto (moto, torito o bicicleta). Se refresca cada 10 s y vibra
    al recibir un servicio nuevo. Las ofertas `SOLICITADO` solo se muestran si
    el rider está libre y su vehículo coincide; la primera aceptación gana con
    un CAS en la base (`/api/repartidor/acceso/[token]/ride-action`).
    La vista usa 4 pestañas tipo app de reparto (Carreras, En curso,
    Ganancias y Perfil), con radar de ofertas, sonido de aviso activable,
    pantalla encendida mientras está en línea, meta diaria y resumen semanal
    calculado en hora de Bolivia.
  - `/comercio/acceso/[token]`: pedidos del comercio ordenados por urgencia
    (nuevos → en cocina → en reparto), con tiempo de espera, botones para
    aceptar, marcar listo o cancelar. Se refresca cada 8 s y suena/avisa cuando
    entra un pedido nuevo.
  - Los enlaces se envían por WhatsApp al aprobar al rider y al asignarle una
    carrera; el comercio recibe su enlace con cada pedido nuevo.
  - APIs de refresco: `/api/comercio/acceso/[token]/orders` y
    `/api/repartidor/acceso/[token]/orders` (solo lectura, autenticadas por el
    token del enlace).
- **Pedidos desde la app (APK/PWA)**: `POST /api/app/orders` crea el pedido
  directo en la base reutilizando `createOrderQuote` +
  `confirmAndCreateOrder` con `source: "APP"`. El precio siempre se recalcula
  en el servidor y `Order.clientRequestId` es único: si la red falla y la app
  reintenta, devuelve el mismo pedido (idempotente). Solo si el servidor falla
  o el carrito mezcla comercios, `/pedir` cae al respaldo por WhatsApp. La
  migración es `prisma/migrations/20261207120000_app_order_channel/`.
- El pedido confirmado avisa por WhatsApp al comercio; al asignar repartidor se
  avisa al rider y al cliente. En las carreras de pasajero se avisa al cliente
  cuando el conductor acepta, inicia y finaliza (`notifyCustomerRideStatus`).
  El cliente sigue el pedido o la carrera en `/seguimiento/[id]`. Esa pantalla
  adapta los textos: “pedido/repartidor” para delivery y
  “carrera/conductor/vehículo” para mototaxi, con consejos y estados propios.
- En el mapa de seguimiento y en el panel del rider, el repartidor se muestra
  como un **muñequito en moto visto desde arriba** (SVG propio) dentro de un
  círculo amarillo con pulso animado; la moto rota según el rumbo entre dos
  lecturas GPS. Estilos en `src/app/globals.css` (`.tropigo-rider-*`). En el
  seguimiento del pedido la moto siempre entra en el encuadre del mapa y, si el
  comercio no tiene coordenadas, la ruta punteada se traza desde el vehículo
  hasta el destino. “Mis pedidos” muestra ese mismo mapa en vivo en cada pedido
  activo, y el rastreo por código usa el ID privado guardado en el historial
  para mostrar la moto sin exponer datos en la búsqueda pública. Al solicitar
  una carrera, la tarjeta de confirmación también muestra el mapa en vivo con
  el conductor y su vehículo.
- Los pedidos se resuelven por `comercioId` y `productoId` cuando están
  disponibles. `matchUnique` ignora el prefijo `[DEMO]` en ambos lados, así que
  tanto “[DEMO] Mandados Express TropiGO” como “Mandados Express TropiGO”
  apuntan al mismo comercio. Un comercio sin productos disponibles no puede
  cotizar: se responde con un mensaje claro que sugiere Mercado TropiGO.
- En la app (APK), **Mis pedidos** consulta el estado real cada 12 s desde
  `/api/public/tracking/[id]`: muestra línea de avance (Recibido → Cocina →
  Listo → Asignado → En camino → Entregado), nombre del repartidor, placa y ETA.
  Cada pedido guarda `orderId` en `localStorage` (`tropigo.orders`).
- `/trabajadores` es el portal de acceso para trabajadores dentro de la misma
  app: el repartidor se registra en `/registro/repartidor` y luego entra con el
  enlace/código que recibe por WhatsApp; el comercio entra con su enlace de
  acceso. Desde ahí se abren los paneles `/repartidor/acceso/[token]` y
  `/comercio/acceso/[token]` para aceptar, preparar, recoger y entregar pedidos.
  La entrada está en **Perfil → Soy repartidor o comercio**.
- **Verificación de cuentas por WhatsApp** (cliente, comercio y repartidor): se
  envía un código de 6 dígitos que vence en 10 minutos (máximo 5 intentos,
  reenvío cada 45 s) y se guarda solo el hash en `PhoneVerification`
  (`src/lib/accounts/verification.ts`). APIs públicas
  `/api/public/account/verify/start|confirm` y `/api/public/account/profile`;
  APIs por token `/api/comercio/acceso/[token]/profile` y
  `/api/repartidor/acceso/[token]/profile`. La tarjeta de verificación es el
  componente `src/components/accounts/phone-verification.tsx`. Reglas:
  - Cambiar el WhatsApp de una cuenta reinicia su verificación.
  - Un comercio queda `PENDIENTE` al registrarse; verificar su WhatsApp lo pasa
    a `EN_REVISION` y generar su enlace de cocina lo marca `VERIFICADO`.
  - Un repartidor responde a `PENDIENTE_APROBACION` / `ACTIVO` (aprobación del
    CRM) y por separado `phoneVerifiedAt` (WhatsApp verificado).
  - Los datos de cliente (nombre, dirección, referencia) se comparten entre la
    app y la IA vía `/api/public/account/profile`.
- **Registro público de comercios** en `/registro/comercio`
  (`POST /api/public/registro/comercio`): guarda el comercio en `PENDIENTE` sin
  `accessToken`; queda oculto hasta que TropiGO lo apruebe. Enlace desde
  `/trabajadores` y desde el perfil de `/pedir`.
- Hoy existe **una sola APK** (cliente, `bo.tropigo.app`, WebView a `/pedir`).
  Los trabajadores usan la misma app con sus enlaces por token; una APK separada
  para trabajadores aún no está creada.
- **GPS en segundo plano de la APK** (`android/app/src/main/java/bo/tropigo/app/`):
  `RiderLocationService` es un servicio en primer plano (tipo `location`) que
  sigue enviando la ubicación a `/api/repartidor/acceso/[token]/location` con la
  pantalla apagada. La web lo activa por el puente `window.TropiGOLocation`
  (`start(token)` / `stop()` / `isRunning()`), definido en
  `TropiGOLocationBridge` y registrado en `MainActivity`. En el navegador se
  mantiene el `navigator.geolocation` de siempre. La notificación del servicio
  tiene un botón **Detener**. Requiere `FOREGROUND_SERVICE_LOCATION` y
  `POST_NOTIFICATIONS`; el APK actual es `versionCode 3` (`1.2`) y se sirve en
  `/tropigo.apk`.
- **Enlaces que abren la APK**: App Links verificados para
  `/repartidor/acceso`, `/comercio/acceso`, `/trabajadores` y `/seguimiento`
  (`public/.well-known/assetlinks.json` con la huella SHA-256 del keystore de
  debug). `MainActivity` carga el enlace recibido en la misma WebView, así el
  GPS de fondo se activa al tocar el enlace de WhatsApp sin pasar por el
  navegador. Si algún día se firma con otro keystore, hay que actualizar esa
  huella.
- **Compilar y publicar la APK**: `powershell -ExecutionPolicy Bypass -File
  scripts/build-apk.ps1`. El script sincroniza, compila `assembleDebug`, re-alinea
  con `zipalign` y firma con el keystore de debug antes de dejar el archivo en
  `public/tropigo.apk`. Es necesario porque AGP 8.13 inserta relleno de 64 KB por
  entrada (el APK pasa de ~4 MB a ~18 MB si se publica el `app-debug.apk` tal
  cual). `capacitor.config.ts` usa `webDir: "android-shell"` para no empaquetar
  las imágenes y el propio APK dentro de la app; la app siempre carga
  `server.url` (producción).
- “Insumos”, “abarrotes”, “limpieza”, “frescos” o “compra de mercado” se
  interpretan como Mercado TropiGO: `consultar_catalogo` traduce la intención,
  prioriza Mercado y el prompt operativo prohíbe cotizar en comercios vacíos.
  `/pedir` solo lista comercios abiertos con al menos un producto disponible.
  La app no bloquea la primera visita con un login: pide nombre y WhatsApp solo
  al confirmar el pedido o desde **Perfil → Mis datos de contacto**, y no
  muestra categorías de licores.
- Los productos del **Mercado TropiGO** (`slug: mercado-tropigo`) son abarrotes,
  lácteos, frescos, panadería, bebidas, snacks, limpieza, cuidado personal,
  bebés y mascotas, con marcas bolivianas e internacionales que se venden en
  Bolivia (153 productos), con fotos packshot locales en
  `public/products/mercado/` (`scripts/seed-market-products.ts` las carga de
  forma idempotente por `order` y las guarda como data URL para servirlas por
  `/api/public/product-image/[id]`). La IA las envía por WhatsApp y `/pedir` las
  muestra con `object-contain` sobre fondo blanco, con búsqueda sin acentos y
  filtros por categoría.
- Worker de Render opcional para el modo QR no oficial.
- CRM de conversaciones en vivo: polling cada 2 s, filtros (todas / IA activa /
  humano / cerradas), envío en un clic y layout móvil lista↔chat.
- Auto-reanudación: si un operador toma el control y no responde en
  `AI_AUTO_RESUME_SECONDS` (17 s por defecto), TropiBot retoma el chat. También
  hay un barrido cada 5 s que recupera chats abandonados tras un reinicio.
- Respuestas breves y premium: máximo ~320 caracteres y 4 líneas, con 1–3
  emojis y sin líneas repetidas; los resúmenes de pedido y las URLs se
  conservan completos. Se normaliza el Markdown de dos asteriscos al formato de
  WhatsApp (`*negrita*`).
- Menú de bienvenida con **3 botones nativos** de WhatsApp (Baileys). Al tocar,
  la opción se envía directamente. Si el número personal descarta los botones,
  se cae a una encuesta táctil y, por último, a un menú numerado de texto.
- Los números LID se resuelven con `senderPn`/`participantPn`/`remoteJidAlt` y
  se guarda `Customer.whatsappLid`; el CRM muestra el teléfono real, no el LID.
- La IA puede enviar dentro del chat: fotos del catálogo, ubicación en mapa
  (`enviar_ubicacion`), QR personal de fidelidad (`enviar_qr_fidelidad`) y QR de
  pago (`enviar_qr_pago`). Todo lo enviado se guarda como `Message` con
  `mediaUrl` para que el CRM lo muestre.
- Si los productos no tienen fotos cargadas, el worker genera una **tarjeta PNG
  del catálogo** (`src/lib/catalog/card.ts` y `/api/public/catalog-card`) y la
  envía igual por WhatsApp. Así el cliente nunca recibe solo texto.
- Diagnóstico táctil: escribir `#botones` en el chat envía 4 formatos (native
  flow, botones clásicos, plantilla y encuesta) para confirmar cuál renderiza
  WhatsApp. `#fotos` envía la tarjeta del catálogo al instante.
- Los botones nativos no están garantizados en un número personal con Baileys:
  WhatsApp puede descartarlos en silencio. Para botones 100% garantizados se
  necesita WhatsApp Business (Cloud API oficial o app Business).
- Keep-alive gratuito del worker: `.github/workflows/keep-worker-awake.yml`
  hace ping a `/health` cada 5 minutos para que Render free no duerma. Se
  recomienda además un monitor externo gratuito (cron-job.org) cada 5 min,
  porque los cron de GitHub pueden retrasarse. Guía completa en
  `docs/WHATSAPP-24-7.md`.
- **Un solo worker activo**: el asistente de WhatsApp corre en Render. Si
  `WORKER_URL` apunta a un worker remoto conectado, el worker local se niega a
  arrancar (evita el conflicto 440 y respuestas duplicadas). `npm run dev` ya no
  levanta el worker; para forzarlo usa `ALLOW_LOCAL_WORKER=true`.
- La IA por **chat web** y el botón **Forzar IA** del CRM corren dentro del
  servidor Next (`runAgentChat`), así que funcionan en local sin worker y usan
  las API keys del `.env` o las guardadas desde Ajustes → IA.
- Cierre de caja y liquidaciones de repartidores en `/dashboard/liquidaciones`:
  auditoría en tiempo real de entregas y carreras de mototaxi, cruce automático de
  efectivo vs digital (QR Simple/transferencias), conciliación de subtotales de
  comida con restaurantes, balances netos (a rendir o a cobrar), envío de resumen
  formateado para WhatsApp y registro oficial en `RiderSettlement` con un clic.
- Modelos de IA vigentes (noviembre 2026): Gemini `gemini-3.1-flash-lite`,
  Groq `openai/gpt-oss-120b` y OpenRouter `openrouter/free`. Los IDs retirados
  (`llama-3.3-70b-versatile`, `meta-llama/llama-3.3-70b-instruct:free`) se
  migran automáticamente desde `src/lib/ai/model-defaults.ts`; no hace falta
  reconfigurar la base de datos.

## 3. Comandos

```bash
npm install
npm run dev          # BD local + web (sin worker: el asistente vive en Render)
npm run dev:full     # BD local + web + worker local (solo si Render está suspendido)
npm run dev:worker   # solo el worker Baileys
npm run build        # prisma generate + next build
npm start            # servidor de producción
npm run start:worker # worker Baileys
npm run qr:page      # página local (127.0.0.1:3999) con el QR vivo del worker
npx tsc --noEmit     # verificación de tipos
npx prisma migrate deploy
npx prisma studio
```

Verificaciones recomendadas antes de cada deploy:

```bash
npx tsc --noEmit
npm run build
```

> **NUNCA** ejecutes `prisma migrate reset` ni `npm run db:seed` sobre una base
> con datos reales. El seed borra y recrea información.

## 4. Arquitectura clave

```
src/app/api/channels/whatsapp/webhook/route.ts  Webhook Meta (texto, audio, imagen, QR)
src/app/api/webchat/chat/route.ts               Chat web aislado por sesión
src/lib/ai/agent.ts                             Orquestador de herramientas
src/lib/ai/tools/index.ts                       Registro de herramientas + contexto vivo
src/lib/ai/tools/loyalty-tool.ts                consultar_mi_fidelidad
src/lib/ai/tools/loyalty-code-tool.ts           consultar_fidelidad_por_codigo
src/lib/ai/tools/payments-tool.ts               consultar_metodos_pago
src/lib/ai/tools/payment-status-tool.ts         consultar_mis_pagos
src/lib/ai/tools/location-request-tool.ts       solicitar_ubicacion
src/lib/ai/tools/send-location-tool.ts          enviar_ubicacion (mapa en WhatsApp)
src/lib/ai/tools/catalog-visual-tool.ts         mostrar_catalogo_visual (fotos)
src/lib/ai/tools/loyalty-qr-tool.ts             enviar_qr_fidelidad
src/lib/ai/tools/loyalty-name-tool.ts           registrar_nombre_fidelidad
src/lib/ai/tools/payment-qr-tool.ts             enviar_qr_pago
src/lib/payments/types.ts                       Métodos de pago y normalización
src/lib/payments/service.ts                     Lectura/guardado de métodos
src/lib/payments/rider.ts                       QR personal de cobro del rider
src/lib/payments/receipt-service.ts             Registro/verificación de comprobantes
src/lib/geo/delivery-center.ts                  Centro, distancia y ubicación guardada
src/lib/geo/maps-distance.ts                    Distancia real por carretera (Google Maps API)
src/lib/geo/reverse-geocode.ts                  Dirección aproximada (Nominatim)
src/lib/calendar/google-calendar.ts             Agendamiento automático en Google Calendar
src/lib/tracking/service.ts                     Datos de seguimiento y mapa
src/lib/rides/access.ts                         Datos compartidos de carreras para el panel
src/lib/rides/vehicle.ts                        Normaliza moto/torito/bicicleta y ofertas
src/lib/whatsapp/notifications.ts               Notificaciones automáticas por WhatsApp al cliente
src/lib/access/tokens.ts                        Tokens de acceso rápido para riders y comercios
src/app/registro/repartidor/                    Registro público de repartidores
src/app/repartidor/acceso/[token]/              Panel del rider por enlace de WhatsApp
src/app/comercio/acceso/[token]/                Panel de cocina por enlace de WhatsApp
src/app/api/public/registro/repartidor/         API del registro público
src/app/api/repartidor/acceso/[token]/action/   Acciones de 1 toque del pedido
src/app/api/repartidor/acceso/[token]/ride-action/ Acciones de la carrera (aceptar/iniciar/finalizar)
src/app/api/comercio/acceso/[token]/action/     Acciones de 1 toque del comercio
src/lib/app-url.ts                              URL pública para enlaces
src/app/layout.tsx + src/app/fonts/             Fuentes autoalojadas (next/font/local):
                                                el build de Docker no descarga Google Fonts
src/lib/ai/config-manager.ts                    System prompt
src/lib/ai/response-format.ts                   Respuestas breves, sin repeticiones, URLs intactas
src/lib/whatsapp/worker-url.ts                  URL del worker (local / Render)
src/app/api/channels/whatsapp/worker-status/    Estado del worker para el CRM
scripts/worker-forever.bat                      Worker 24/7 en PC con reinicio automático
docs/WHATSAPP-24-7.md                           Guía de disponibilidad 24/7
src/lib/loyalty/service.ts                      Sellos, premios, QR, canje
src/lib/loyalty/code.ts                         Normalización TGO-XXXXXXXX
src/lib/loyalty/qr-decode.ts                    Lectura de QR con jsqr + sharp
src/lib/loyalty/prompt.ts                       Contexto de tarjeta para la IA
src/lib/orders/order-service.ts                 Cotización, pedido y premio
src/lib/rides/fare.ts                           Tarifas de mototaxi
src/worker/index.ts                             Worker Baileys opcional
src/app/dashboard/ajustes/                      Tarifas, pagos, distancia y fidelidad
src/app/dashboard/repartidores/                 Riders + QR personal de cobro
src/app/dashboard/liquidaciones/                Cierre de caja y liquidaciones de flota
src/app/api/admin/settlements/                  API de liquidaciones y auditoría en vivo
src/lib/settlements/service.ts                  Cálculo de balances, conciliación y WhatsApp
src/app/api/admin/riders/[id]/payment-qr/       Guardar QR de cobro del rider
src/app/dashboard/fidelidad/                    Tarjetas, QR, sellos y canje
src/app/fidelidad/[code]/page.tsx               Tarjeta pública
src/app/pagar/[id]/                             Página pública de pago con QR
src/app/seguimiento/[id]/                       Mapa de seguimiento en vivo
src/app/api/public/payments/report/             Reporte de pago del cliente
src/app/api/public/product-image/[id]/          Foto pública del producto (WhatsApp/Meta)
src/app/api/public/loyalty-qr/[code]/           QR personal de fidelidad como PNG
src/app/api/repartidor/location/                GPS autenticado del repartidor
src/app/api/public/tracking/[id]/               API de seguimiento privado
prisma/schema.prisma                            Modelo de datos
prisma/migrations/                              Migraciones (baseline + aditivas)
docs/CONFIGURAR-META.md                         Guía de Meta
```

## 5. Reglas de fidelidad (importante)

- La tarjeta tiene **dos ruletas**:
  - **Primera ruleta**: se activa en el servicio `loyaltyFirstPrizeAt` (7 por
    defecto). No reinicia los sellos; solo marca
    `Customer.loyaltyFirstWheelClaimed = true`.
  - **Ruleta final**: se activa en el servicio `loyaltyStampsRequired` (11 por
    defecto). Reinicia los sellos a 0 y vuelve a habilitar la primera ruleta.
- `stampsNeeded = stampsRequired` y `firstStampsNeeded = firstPrizeAt`: cada
  pedido/carrera suma un sello y el sello número 7/11 desbloquea su ruleta.
- Los sellos se guardan en `Customer.loyaltyStamps`.
- Los pedidos se sellan al pasar a `ENTREGADO` (`awardLoyaltyOnDelivery`).
- Las carreras se sellan al pasar a `FINALIZADO`
  (`awardLoyaltyOnRideCompletionById`) solo si `loyaltyCountRides = true`.
- El cliente gira cada ruleta en `/fidelidad/TGO-XXXXXXXX`
  (`spinLoyaltyPrize(code, tier)` con `tier = FIRST | FULL`). Cada giro crea un
  `LoyaltyPrizeClaim` con código único (`TGO-P-XXXXXX`), estado `PENDIENTE` y
  vencimiento a 30 días. El giro es idempotente por nivel.
- Premios posibles: catálogo `FIRST` (premios más pequeños) y `FULL` (catálogo
  completo), en `src/lib/loyalty/prizes.ts`.
- Los premios de pedido se aplican solos al cotizar y se consumen al confirmar
  (`getLoyaltyDiscountForQuote` + `consumeOrderPrizeClaim`). Los de carrera se
  consumen al solicitar la mototaxi (`consumeRidePrizeClaim`) y se reflejan en
  `RideTrip.discountAmount`.
- Si el pedido se cancela, el premio vuelve a `PENDIENTE`
  (`restoreLoyaltyOnCancellation`) para que el cliente no lo pierda.
- El QR que se envía por WhatsApp abre la tarjeta digital
  `https://TU_DOMINIO/fidelidad/TGO-XXXXXXXX` (con sellos, premios y ruletas).
  `getAppUrl()` descarta `localhost` en producción para que el QR siempre abra
  en el teléfono del cliente.
- El nombre en la tarjeta pública y en la consulta por código va enmascarado.
- Si `loyaltyDoubleStampsUntil` está vigente, cada pedido/carrera suma 2 sellos
  (`stampsPerEvent = 2`), con tope en `stampsNeeded`.
- Niveles informativos: Bronce (0-9 servicios), Plata (10-29), Oro (30+).
- `getLoyaltySummary` y `getLoyaltyCardByCode` devuelven nivel, progreso,
  sellos dobles, historial reciente, primera ruleta y ruleta final; la IA recibe
  contexto proactivo de ambas.
- El CRM permite asignar manualmente el premio de la primera ruleta (`tier =
  FIRST`, conserva sellos) o de la ruleta final (`tier = FULL`, reinicia).

## 6. WhatsApp oficial (Meta)

1. Crear app en https://developers.facebook.com/apps con el caso de uso
   “Connect with customers through WhatsApp”.
2. Guardar `Phone Number ID`, `WABA ID`, token y App Secret en
   **Canales → Credenciales Oficiales Cloud API**.
3. Webhook:
   - URL: `https://tropigo-ai.vercel.app/api/channels/whatsapp/webhook`
   - Verify token: `tropigo_verify_token_2025`
   - Campo: `messages`.
4. El número de prueba sirve para 5 destinatarios verificados.
5. Para el chip nuevo: agregarlo en Meta, verificar, copiar el nuevo
   `Phone Number ID` y actualizarlo en el CRM. El webhook y el token se mantienen.

Más detalle en `docs/CONFIGURAR-META.md`.

## 7. Variables de entorno

El archivo `.env` real viaja **solo** dentro del backup cifrado. Nunca se sube a
Git. Las variables principales:

- `DATABASE_URL` / `DIRECT_URL` (Supabase pooler 6543 / 5432).
- `APP_URL` (URL pública; en producción `https://tropigo-ai.vercel.app`).
- `ENCRYPTION_KEY` (64 hex; cifra credenciales y firma sesiones).
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `OPERATOR_PASSWORD`.
- `GEMINI_API_KEY`, `GEMINI_MULTIMODAL_MODEL`.
- `WHATSAPP_PROVIDER` (`META_CLOUD_API` recomendado; `BAILEYS_QR` solo pruebas).
- `WORKER_URL` (URL pública del worker Baileys; en local se usa
  `http://127.0.0.1:3001`).
- `WORKER_SECRET` (opcional; header `x-worker-secret` entre CRM y worker).
  Debe ser **el mismo valor en Render y Vercel**; en Render, con
  `NODE_ENV=production`, si falta el secreto el worker rechaza todo envío con
  `401 {"success":false,"error":"No autorizado."}` aunque el bot esté conectado.
  El worker ignora espacios o saltos de línea al final del valor para tolerar
  los que Render agrega al pegar la variable.
  Si `/api/public/account/verify/start` responde `sent:false`, revisar esto
  primero.
- `AI_AUTO_RESUME_SECONDS` (17 por defecto).
- `WHATSAPP_BATCH_DELAY_MS` (2500 por defecto).
- `META_PHONE_NUMBER_ID`, `META_WABA_ID`, `META_SYSTEM_TOKEN`,
  `META_WEBHOOK_VERIFY_TOKEN`, `META_APP_SECRET`.
- `GOOGLE_MAPS_API_KEY` (opcional; distancia real por carretera con Google Maps).
- `GOOGLE_CALENDAR_ID`, `GOOGLE_SERVICE_ACCOUNT_JSON` (opcional; agendamiento automático en Google Calendar).

## 8. Backup y restauración

- `TropiGO-AI-completo-*.7z`: código + `.env` + datos exportados, cifrado con
  contraseña (AES-256, cabeceras cifradas). **No compartir.**
- `TropiGO-AI-codigo.zip`: solo código y documentación, sin secretos. Se puede
  subir a MediaFire o compartir.
- `LEEME-PRIMERO.txt`: pasos para la otra PC.
- `SHA256SUMS.txt`: checksums para verificar la descarga.

En la otra PC:

```bash
# 1. Extraer el 7z con 7-Zip (contraseña del backup)
# 2. Abrir la carpeta TropiGO-AI
npm install
npm run build
npm run dev
```

La base de datos ya está en Supabase; no hay que instalar PostgreSQL. Solo hay
que cambiar el número de WhatsApp cuando Meta lo entregue.

## 9. Seguridad

- No commitear `.env`, tokens, contraseñas ni claves.
- Si `ENCRYPTION_KEY` se filtra, rotarla en Vercel/Render y en `.env`. Las
  sesiones viejas quedan invalidadas.
- El repo puede ser público solo si no contiene secretos.
- No usar el número personal con Baileys si se quiere conservar.
- El modo oficial de Meta es la ruta recomendada para producción.

## 10. Próximos pasos sugeridos

1. Crear la app de Meta en la otra laptop y cargar credenciales.
2. Probar el número de prueba con `+591 57770679`.
3. Comprar el chip nuevo y migrar el `Phone Number ID`.
4. Cargar los QR reales de pago del negocio y el QR personal de cada rider.
5. Confirmar la tarifa por km (hoy 2 km incluidos y 2 Bs/km) y las coordenadas
   reales de la Plaza Principal.
6. Evaluar Render solo si se quiere el modo QR no oficial.
7. Evolucionar el demo a la app final tipo Yango/PedidosYa:
   - repartidores y seguimiento en tiempo real,
   - pagos QR/Tigo Money,
   - notificaciones push,
   - multi-zona y multi-ciudad.
