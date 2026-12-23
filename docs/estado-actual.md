# Estado actual

**Corte:** diciembre 2026. Este documento describe lo que ya existe. Antes de
construir algo, verifica aquí y en el código; si hay contradicción, gana el
código.

## Superficies del producto

| Superficie | Ruta | Usuario |
|---|---|---|
| App cliente (APK/PWA) | `/pedir`, `/seguimiento/[id]`, `/compartir/[token]`, `/regalo/[token]`, `/seguridad`, `/fidelidad/[code]`, `/pagar/[id]` | Cliente final |
| Portal de trabajadores | `/trabajadores` | Rider y comercio |
| Panel del rider | `/repartidor/acceso/[token]`, `/repartidor/mapa` | Rider |
| Mapa y directorio (CRM) | `/dashboard/mapa` | Admin y operadores |
| Panel de cocina | `/comercio/acceso/[token]` | Comercio |
| CRM | `/dashboard/*` | Admin y operadores |
| Chat web | `/demo`, `/api/webchat/chat` | Visitante |
| Worker WhatsApp | Render | Sistema |

## Lo que está implementado

### App y checkout

- `/pedir` mobile-first con catálogo navegable como invitado: búsqueda sin
  acentos, filtros por categoría y detalle de productos sin login.
- El login se exige al accionar (agregar producto, confirmar pedido, solicitar
  viaje, envío express, perfil/pedidos); la acción pendiente se reanuda tras
  iniciar sesión. `POST /api/app/orders` y `POST /api/public/rides/create`
  también exigen sesión (`401 UNAUTHORIZED`).
- Los datos de contacto, dirección y referencia se completan desde **Perfil →
  Mis datos de contacto**.
- `POST /api/app/orders` crea el pedido con `source: "APP"`, recalcula precios
  en el servidor y es idempotente por `clientRequestId`.
- Si el servidor falla o el carrito mezcla comercios, cae al respaldo por
  WhatsApp.
- **Mis pedidos** consulta el estado real cada 12 s en
  `/api/public/tracking/[id]` y guarda `orderId` en `localStorage`
  (`tropigo.orders`).
- Pantalla de verificación de WhatsApp antes de operar, con código de 6 dígitos.
- Perfil con datos de contacto, dirección, referencia y accesos de trabajador.
- Tarjeta de fidelidad pública con sellos, niveles, historial y dos ruletas.
- Página de pago `/pagar/[id]` con métodos configurados, QR del negocio o del
  rider, y reporte de comprobante.
- Seguimiento `/seguimiento/[id]` con mapa, ETA, estados y textos adaptados a
  delivery o mototaxi.

### Pedidos

- Cotización y confirmación con `createOrderQuote` + `confirmAndCreateOrder`.
- Estados: `RECIBIDO → EN_PREPARACION → LISTO_RECOJO → ASIGNADO → EN_CAMINO →
  ENTREGADO`; `CANCELADO` en cualquier punto permitido.
- Despacho automático al pasar a `LISTO_RECOJO` si
  `BusinessProfile.autoAssignRiders` está activo: se crea una oferta con
  vencimiento de 90 s al rider activo y disponible con menos entregas. Si no
  acepta, el tick la pasa al siguiente; tras 3 intentos el pedido entra a la
  cola de excepciones visible en `/dashboard/excepciones`
  (`docs/operaciones/despacho-automatico.md`).
- Notificaciones por WhatsApp al comercio, rider y cliente según el cambio de
  estado.
- Historial de estados, descuentos, rating y auditoría.
- Los pedidos resuelven `comercioId` y `productoId` cuando están disponibles;
  `matchUnique` ignora el prefijo `[DEMO]`.

### Mototaxi

- Solicitud de carrera con origen, destino, distancia y tarifa configurable.
- Ofertas `SOLICITADO` visibles solo para riders libres con vehículo compatible.
- Primera aceptación gana con CAS en la base.
- Estados: `SOLICITADO → CONDUCTOR_ASIGNADO → EN_CURSO → FINALIZADO` (o
  `CANCELADO`).
- Panel del rider con 5 pestañas (Carreras, En curso, Ganancias, Perfil y Mapa),
  radar, sonido, pantalla encendida, meta diaria y resumen semanal en hora de
  Bolivia.
- Tarifas de mototaxi y torito configurables desde **Ajustes** (mínimo 10 Bs.).
- Descuento por premio de fidelidad aplicado a la carrera.

### Confianza, programación y logística

- **Pedidos programados:** el cliente elige "Ahora" o "Programar" (hora de
  Bolivia, `datetime-local`; ventana de 20 minutos a 14 días). El pedido nace
  en estado `PROGRAMADO`, no avisa a cocina y el tick de despacho lo activa a
  `RECIBIDO` cuando faltan 20 minutos (`isOrderDueForActivation`), notificando
  a cliente y comercio. `PROGRAMADO` también puede cancelarse.
- **Regalo:** el pedido puede marcarse como regalo con nombre, WhatsApp y
  mensaje opcional para quien recibe. Se genera un enlace privado
  `/regalo/[token]` (`recipientToken`) y un enlace de solo lectura para
  seguimiento `/compartir/[token]` (`shareToken` en pedidos, `sharedToken` en
  carreras) que oculta el teléfono del rider y nunca expone PIN.
  Confirmar o rechazar el regalo queda en el historial; rechazarlo **no**
  cancela el pedido automáticamente (lo revisa el equipo).
- **PIN de entrega y de abordaje:** la app genera PIN de 4 dígitos (comparación
  en tiempo constante). El rider debe dictarlo en su panel para marcar
  `ENTREGADO` (pedido) o iniciar la carrera (`EN_CURSO`), con rate limit y
  bloqueo también en las rutas legadas con sesión. El PIN solo se muestra al
  cliente autenticado en su app; nunca en tracking público, enlaces compartidos
  ni panel del rider (allí solo el indicador `requiresDeliveryPin` /
  `requiresBoardingPin`). Staff del CRM puede resolver excepciones sin PIN.
- **Propina:** informativa, en efectivo y aparte del total (0–50 Bs, redondeo
  0.5); se muestra al rider y al comercio, nunca altera la cotización.
- **Viajes programados y paradas:** hasta 2 paradas intermedias informativas
  (`RideTrip.stopsJson`, no cambian la tarifa). Las carreras programadas se
  ofrecen a los conductores desde 30 minutos antes (`RIDE_OFFER_LEAD_MINUTES`);
  el inicio del viaje se bloquea si faltan más de 20 minutos. El panel del
  rider muestra PIN de abordaje, propina, paradas y programación.
- **Seguridad del cliente (`/seguridad`):** servicios activos, botón SOS o
  reporte de incidente con geolocalización opcional ligado a un pedido/viaje
  propio (`SafetyAlert`), hasta 3 contactos de confianza (`TrustedContact`) y
  últimas alertas. El CRM tiene `/dashboard/seguridad` (detalle, contacto del
  cliente/rider y cambio `EN_ATENCION`/`RESUELTA`) y `/dashboard/logistica`
  (demanda por zonas, horas pico y próximos programados).
- **Migración:** `20261222120000_yango_logistics_safety` (aditiva; tablas
  nuevas con RLS y `REVOKE ALL`). APIs: `/api/app/safety/*`,
  `/api/crm/safety/alerts/[id]`, `/api/public/compartir/[token]`,
  `/api/public/regalo/[token]`.
- **Referencias:** los patrones de producto/UX se inspiraron en capturas de
  PedidosYa y Yango analizadas en `docs/analisis-referencia.md`, sin copiar
  marca, colores ni textos; los hallazgos están en la bóveda
  (`03 UX/Hallazgos PedidosYa.md`).

### Mapa orientativo de Ivirgarzama

- Directorio de negocios y lugares del pueblo y del mercado para que un
  conductor nuevo se oriente: ubicación, logo, teléfono, WhatsApp, horarios,
  categoría, estado "abierto ahora" y "Cómo llegar".
- Modelo `MapPlace` (migración `20261221120000_map_places`, RLS y sin grants
  públicos) sembrado con 278 POIs de `DeliveryZone` y comercios con coordenadas
  (`docs/operaciones/mapa-orientativo.md`).
- Sección **Mapa** en el panel del rider por token (5.ª pestaña), ruta
  `/repartidor/mapa` para riders con sesión y `/dashboard/mapa` ("Mapa &
  Directorio") para staff OPS con CRUD completo y moderación.
- Riders con sesión o token leen y crean/editan solo lo propio; no eliminan ni
  moderan. Clientes no tienen acceso.
- Logos comprimidos en el cliente (JPEG ≤400 KB) o URL `https`, servidos por
  `/api/public/map-place-logo/[id]` con caché inmutable; duplicados cercanos
  rechazados con 409 (`existingId`) y rate limiting en escrituras.
- Filtros rápidos **“Solo ver”** (Restaurantes 30, Farmacias 20, Licorerías 5)
  derivados en código de la categoría/nombre, sin migración ni altas ni cambios
  a los 279 lugares.
- Baja señal: `initialPlaces` SSR en `/repartidor/mapa` y `/dashboard/mapa`,
  caché `localStorage` stale-while-revalidate con modo sin conexión/reintento,
  `PlaceFormSheet` y `PlacesDirectory` (panel por token) con carga dinámica,
  CSS de Leaflet local (sin unpkg) y tiles con `hl=es`/`updateWhenIdle`.
- `/pedir` usa `CustomerLocationPicker` (`next/dynamic`): selector a pantalla
  completa estilo Google Maps con pin central, búsqueda de zonas, GPS, puntos
  frecuentes con coordenadas reales, tarifa de envío y confirmación; conserva
  `localStorage` y `PATCH` de perfil autenticado (`0c732c9`).

### Fidelidad

- Tarjeta con dos ruletas: primera en el servicio 7 (no reinicia sellos) y
  final en el servicio 11 (reinicia la tarjeta).
- Un sello por pedido `ENTREGADO`; opcional por carrera `FINALIZADO`
  (`loyaltyCountRides`).
- Sellos dobles temporales, niveles Bronce/Plata/Oro e historial reciente.
- QR personal `TGO-XXXXXXXX` y canje manual desde el CRM.
- Premios `FIRST` y `FULL`; se aplican al cotizar y se consumen al confirmar.
- Si el pedido se cancela, el premio vuelve a `PENDIENTE`.

### Pagos y liquidaciones

- Métodos configurables: efectivo, QR Simple, Tigo Money, Altoke, Yape, ZAS y
  transferencia.
- Comprobantes por foto con Gemini Vision: monto, billetera, referencia y
  titular. Verificación automática solo con coincidencia; si no, revisión manual.
- QR personal de cobro del rider (`Rider.paymentQrJson`) visible en
  `/pagar/[id]`.
- Cierre de caja y liquidaciones en `/dashboard/liquidaciones`: auditoría de
  entregas y carreras, cruce efectivo/digital, conciliación con comercios,
  balances y registro en `RiderSettlement`.

### WhatsApp e IA

- Worker Baileys en Render, con sesión persistida en Supabase
  (`WHATSAPP_SESSION_PERSIST=true`).
- Meta Cloud API opcional; el webhook ya está verificado.
- Agente único (`runAgentChat`) con herramientas de catálogo, pedidos,
  fidelidad, pagos, ubicación, memoria y handoff.
- Respuestas breves (~320 caracteres), formato WhatsApp y emojis controlados.
- Menú de bienvenida con botones nativos, encuesta táctil y menú numerado como
  fallbacks.
- **Opciones táctiles de la IA (`mostrar_opciones`):** cuando la asistente
  ofrece 2 o 3 alternativas concretas (productos, comercios, bebidas, zonas o
  métodos de pago) envía botones nativos de WhatsApp (`opt_0..`) con un texto
  breve; si el formato nativo no se entrega en 7 s, cae a encuesta y luego a
  menú numerado. Las opciones pendientes se recuerdan por teléfono 30 min y la
  respuesta del cliente (id, título, número o mensaje canónico) se traduce al
  mensaje canónico antes de procesar el pedido. Nunca reemplaza al resumen
  oficial del pedido ni al saludo. Meta Cloud tiene la misma paridad leyendo
  `toolCallsJson`. Diagnóstico: `/health` expone `pendingOptions` y
  `lastButtonFormat`.
- Resolución de LID: `Customer.whatsappLid` → `sock.onWhatsApp()` → JID
  telefónico. Corregido en `b26b1ab`.
- Envío de fotos de catálogo, ubicación, QR de fidelidad y QR de pago; todo se
  guarda como `Message` con `mediaUrl`.
- Diagnóstico táctil `#botones` y `#fotos`.
- Auto-reanudación de la IA tras `AI_AUTO_RESUME_SECONDS` (17 s) y barrido de
  chats abandonados.
- Keep-alive del worker cada 5 minutos
  (`.github/workflows/keep-worker-awake.yml`).

### Cuentas y accesos

- Registro público de repartidores (`/registro/repartidor`) y comercios
  (`/registro/comercio`).
- Verificación de WhatsApp con código de 6 dígitos, 10 minutos, 5 intentos y
  reenvío cada 45 s; solo se guarda el hash (`PhoneVerification`).
- **Accesos separados por tipo de usuario:**
  - `/login` es el acceso de **clientes** (`POST /api/public/customer-auth/login`;
    solo rol `CUSTOMER`). Muestra avisos de sesión vencida, cierre de sesión y
    contraseña actualizada, enlace a recuperación, botón **Continuar con Google**
    cuando el proveedor está activo en Supabase y acceso a crear cuenta en
    `/pedir?auth=register`.
  - `/crm/login` es el acceso del **CRM** (equipo, comercios y riders) con la
    UI de operaciones; `from` solo acepta `/dashboard`, `/comercio` y
    `/repartidor`.
  - Cada endpoint rechaza el rol cruzado con `403` (`CUSTOMER_ACCOUNT` /
    `STAFF_ACCOUNT`) después de validar la contraseña. El middleware redirige
    `/dashboard`, `/comercio` y `/repartidor` a `/crm/login`, y `/cuenta` a
    `/login`. El logout redirige al login que corresponde al rol de la sesión.
  - Los flujos de verificación y OAuth de clientes no pueden reclamar, modificar
    ni iniciar sesión con cuentas del CRM (`StaffAccountError` → `403`).
- Verificación por correo con Supabase Auth (código OTP + enlace) y acceso con
  Google OAuth listos en código; falta cargar SMTP de Brevo y habilitar Google
  en Supabase (`docs/operaciones/correo-y-google.md`).
- `/cuenta` exige sesión autenticada; ante un 401 muestra un aviso y lleva al
  login preservando el destino. La sesión y los enlaces de recuperación se
  gestionan desde el mismo panel.
- Recuperación de contraseña por WhatsApp: `POST /api/auth/forgot-password`
  guarda en `PasswordResetToken` solo el hash SHA-256 con secreto de sesión,
  TTL de 30 min y un solo uso; el enlace `/reset-password?token=...` se envía
  por WhatsApp. Respuesta genérica anti-enumeración y rate limiting por IP y
  objetivo. El cambio de contraseña elimina las sesiones registradas en BD.
- Paneles por token sin correo ni contraseña; el enlace se envía por WhatsApp.
- Rider: aprobación desde el CRM y apagado/encendido sin suspender.
- Comercio: `PENDIENTE → EN_REVISION → VERIFICADO` al verificar WhatsApp y
  generar su enlace de cocina.
- **Baja de cuenta (requisito Play Store):** Perfil → **Eliminar mi cuenta** y
  página pública `/eliminar-cuenta`. Exige confirmar con `ELIMINAR`, bloquea si
  hay pedidos o carreras activos, borra datos personales y anonimiza el
  historial contable (`src/lib/accounts/delete-account.ts`).

### APK Android

- Una sola APK cliente (`bo.tropigo.app`, WebView a `/pedir`), versión `1.3`
  (`versionCode 4`), firmada con la upload key de release (keystore fuera del
  repo); el AAB está listo para subir a Play Console. `public/tropigo.apk` es
  el APK release 1.3 y `assetlinks.json` incluye la huella de la upload key
  además de la debug.
- Los trabajadores usan la misma app con sus enlaces por token.
- GPS en segundo plano con `RiderLocationService` (servicio en primer plano,
  notificación con botón **Detener**).
- Puente `window.TropiGOLocation` (`start(token)`, `stop()`, `isRunning()`).
- App Links para `/repartidor/acceso`, `/comercio/acceso`, `/trabajadores` y
  `/seguimiento` (`public/.well-known/assetlinks.json`).
- Build: `scripts/build-apk.ps1` (zipalign + firma debug + copia a
  `public/tropigo.apk`).
- Endurecimiento: sin tráfico HTTP en claro (`cleartext: false`,
  `usesCleartextTraffic="false"`, `allowMixedContent: false`) y sin respaldo
  automático de datos de la WebView (`allowBackup="false"`).

### PWA, rendimiento y publicación web

- `src/app/manifest.ts` expone `/manifest.webmanifest` con iconos 192/512,
  icono maskable y accesos directos a Delivery, Mototaxi y Rastreo.
- Metadatos globales en `src/app/layout.tsx` con `metadataBase` de producción,
  Open Graph y Twitter Card usando `/images/og-tropigo.jpg` (1200×630,
  ~40 KB), generado por `scripts/generate-brand-assets.cjs`.
- `public/sw.js` cachea solo estáticos públicos y `/offline.html`; nunca HTML
  autenticado ni APIs. Se registra en producción desde `PwaRegister`.
- Esqueletos de carga por ruta en `/pedir`, `/dashboard`,
  `/comercio/acceso/[token]` y `/repartidor/acceso/[token]`.
- Cabeceras de caché para imágenes/iconos y `no-store` para `/sw.js` en
  `next.config.ts`.
- Página pública `/privacidad` con términos y política de privacidad enlazada
  desde el footer de la portada, y `/eliminar-cuenta` pública con link desde
  `/privacidad`.
- Guía de publicación en Play Store: `docs/operaciones/play-store.md`.

### Seguridad y base de datos

- RLS activo en todas las tablas de `public` sin políticas para `anon` /
  `authenticated`; migración `20261216130000_rls_hardening` revocó grants y
  defaults para objetos futuros (`docs/operaciones/entorno-y-datos.md`).
- Secretos de sesión y bootstrap fallan cerrado si faltan variables; JWT
  verificado solo con `HS256`.
- Endpoints privados protegidos por rol (`apiGuardRole` / `requireRole`) en
  mensajería, IA, integraciones, scraping, canales, zonas y configuración.
- El perfil del cliente usa solo la sesión autenticada; se cerró la fuga que
  permitía leer dirección, coordenadas y fidelidad de cualquier teléfono.
- OAuth de Google con `state` firmado por HMAC y rol admin obligatorio.
- Webhook de Meta falla cerrado: handshake con token configurado (sin valor
  por defecto) y POST con firma HMAC obligatoria. Subidas admin limitadas a
  imágenes ≤4 MB. Sucursales validadas contra su comercio (sin IDOR).
- Cabeceras `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'` y
  `Permissions-Policy` restrictiva.
- Rate limiting en memoria por instancia (`src/lib/auth/rate-limit.ts`) en
  login admin/cliente, envío y confirmación de códigos, recuperación de
  contraseña, registros públicos, pedidos de la app, verificación Supabase,
  reportes de pago, carreras, chat web y seguimiento público.
- Los tokens de recuperación ya no se escriben en logs de producción (solo
  `NODE_ENV !== "production"`).

### Rediseño UX/UI

- Rediseñadas: portada, `/pedir`, seguimiento, pago, registros, fidelidad,
  portal de trabajadores, paneles rider/comercio, perfil, verificación y CRM
  principal.
- Sistema visual aplicado: fondo `#FAF7F2`, tarjetas blancas, bordes
  `#EDE4D7`, texto `#2A1B2C`, secundario `#7A6A75`, morado `#402B42`, amarillo
  `#F5C22B`, naranja `#C84B09`, verde `#004D2E`.
- `src/app/design-system` es referencia visual: **no se modifica** sin pedido
  explícito.

## Hitos recientes

| Commit | Cambio |
|---|---|
| `05c00e2` | Pantalla de pre-login y verificación al entrar a la app. |
| `b26b1ab` | Resolución de LID antes de envíos en frío (fix `bad-request`). |
| `51f3fea` | Portada, pago, registros y accesos con el sistema visual. |
| `f68168a` | Tarjeta de fidelidad y ruletas con el sistema visual. |
| `d97dca3` | Rediseño de `/pedir`, seguimiento, trabajadores y paneles. |
| `52e8eb8` | Seguridad, RLS, PWA, cabeceras y metadatos para Play Store. |
| `b3d435d` | Baja de cuenta anonimizada, `/eliminar-cuenta` y rate limiting. |
| `d11e76a` | Revisión final de seguridad: webhook Meta, uploads, IDOR de sucursales, rate limiting y cabeceras. |
| `4bd2906` | Mapa orientativo de Ivirgarzama: directorio `MapPlace` (279 lugares base), APIs para token/rider/staff, sección Mapa en los tres paneles y fix de logout con `<a>` (evita prefetch de `/api/auth/logout`). |
| `0291f13` | Opciones interactivas de WhatsApp (`mostrar_opciones`) y accesos separados `/login` (clientes) vs `/crm/login` (CRM). |
| `09e29e1` | Catálogo como invitado, login al accionar con reanudación, `/cuenta` autenticada y recuperación de contraseña por WhatsApp. |
| `0c732c9` | Mapa: filtros “Solo ver” (Restaurantes 30 / Farmacias 20 / Licorerías 5), caché local + SSR para baja señal, CSS Leaflet local sin unpkg, carga dinámica y selector de ubicación del cliente estilo Google Maps en `/pedir`. |
| `df079c1` | Operaciones: rotación de `ADMIN_PASSWORD` (130 sesiones cerradas), cierre de los 15 pedidos en cola de excepciones, APK/AAB release `1.3` firmados con upload key, `assetlinks.json` con huella de release y `public/tropigo.apk` actualizado. |

## Pendientes operativos

| Pendiente | Estado | Qué falta |
|---|---|---|
| GPS real del rider | Bloqueado por dispositivo | Un teléfono con la APK, permisos y “Entrar en línea y compartir GPS”. El rider demo sigue con coordenadas `null`. |
| Render Auto-Deploy | Por confirmar | Activar en el dashboard; varios commits se desplegaron manualmente. |
| Credenciales Meta | Pendiente | Cargar Phone Number ID, WABA ID, token y App Secret en **Canales**. |
| APK de producción | Firma release lista; falta Play Console | Keystore definitivo, AAB/APK `1.3` (`versionCode 4`) firmados, `public/tropigo.apk` actualizado y `assetlinks.json` con la upload key. Falta subir el AAB a Play Console y agregar la huella de Play App Signing. |
| Baja de cuenta | Verificada | Flujo completo probado en producción con cliente de prueba y limpiado. Opcional: probar con correo real de Supabase Auth. |
| Recuperación por WhatsApp | Desplegada | Flujo completo probado en local (token hasheado, un solo uso, revocación y nueva contraseña). Falta confirmar la entrega real de un enlace en producción con el worker conectado. |
| Verificación de correo (SMTP Brevo) | Pendiente de credenciales | Crear cuenta Brevo, verificar remitente y cargar SMTP personalizado en Supabase (300 correos/día). Pasos exactos en `docs/operaciones/correo-y-google.md`. |
| Acceso con Google | Pendiente de credenciales | Habilitar proveedor Google en Supabase con Client ID/Secret y redirect URLs (`docs/operaciones/correo-y-google.md`). El botón aparece solo cuando Supabase lo reporta activo. |
| Worker WhatsApp conectado | Pendiente de acción humana | El worker está en `waiting_qr` (`baileysConnected: false`); abrir la página QR local (`npm run qr:page`), escanear con el teléfono del `57770679` y confirmar `/health` (`baileysConnected: true`, `connectedPhone`). |
| Botones de opciones IA | Implementado | Probar en un teléfono real (`hola` o `#botones`) cuando el worker esté conectado y revisar `/health` (`lastButtonFormat`, `pendingOptions`, `lastAckAt`). Si WhatsApp descarta botones en número personal, el worker usa encuesta o texto numerado. |
| Rotación de `ADMIN_PASSWORD` | Rotada (2026-12-22) | Contraseña nueva en `.env` local y archivo seguro fuera del repo; 130 sesiones de admin cerradas y login verificado en producción. La variable de Vercel (solo seed, sin efecto en runtime) sigue con el valor anterior: actualizarla cuando haya acceso a Vercel. |
| Chip nuevo de WhatsApp | Pendiente | Comprar y migrar el número en Meta. |
| Deploy del worker en Render | Pendiente | Render sigue en `868c85f` (sin `mostrar_opciones`); hacer Manual Deploy → Deploy latest commit y confirmar `/health` (`version: "2026-12-options-version"`, `pendingOptions`). |
| Cola de excepciones | Resuelta (0 pendientes) | Los 15 pedidos `RECIBIDO` sin confirmación (14 antiguos + 1 de prueba interno) se cancelaron vía API con historial; la cola quedó vacía, sin ofertas `PENDING` huérfanas. |
| Pedidos demo activos | Sin tocar | 7 pedidos de comercios demo en `EN_PREPARACION`/`ASIGNADO`/`EN_CAMINO` (`TRP-1041`, `1051`, `1052`, `1054`, `1055`, `1056`, `1066`); no están en la cola de excepciones. Confirmar si se cancelan. |
| `WORKER_SECRET` local | Vacío | `.env` local no tiene `WORKER_SECRET`; `npm run qr:page` lee `Channel.qrCode` de Supabase y no lo necesita, pero probar envíos desde local requiere copiar el valor de Render/Vercel por canal seguro. En producción debe ser idéntico en Render y Vercel. |
| Logos y negocios del mapa | Por cargar | La base tiene 279 lugares (POIs y comercios con coordenadas); faltan logos, horarios y teléfonos reales de los negocios y validarlo en calle con un conductor nuevo. |

## Qué no tocar sin pedido explícito

- `src/app/design-system`.
- La paleta y los tokens visuales.
- `prisma/migrations/` existentes (solo agregar migraciones nuevas).
- Los estados y transiciones de `Order` y `RideTrip`.
- Las reglas de las dos ruletas de fidelidad.
- El flujo de pedidos de la app (`/api/app/orders`) y su idempotencia.
- La resolución de LID del worker.
- La configuración de una sola APK y los App Links.
