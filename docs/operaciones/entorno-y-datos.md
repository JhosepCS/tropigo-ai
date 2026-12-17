# Entorno, datos y seguridad

## Archivos de entorno

| Archivo | Se versiona | Uso |
|---|---|---|
| `.env.example` | Sí | Plantilla con nombres y valores de ejemplo. |
| `.env` | **No** | Valores reales de local. |
| `.env.local` | **No** | Overrides locales. |
| Variables de Vercel/Render | — | Configuración de producción. |

Nunca escribas contraseñas, tokens ni cadenas de conexión reales en documentos,
issues, capturas o commits.

## Variables principales

### Núcleo

| Variable | Obligatoria | Notas |
|---|---|---|
| `APP_URL` | Sí | URL pública; en producción `https://tropigo-ai.vercel.app`. |
| `PORT` | No | 3000 por defecto. |
| `NODE_ENV` | Producción | `production` en Vercel/Render. |

### Base de datos

| Variable | Obligatoria | Notas |
|---|---|---|
| `DATABASE_URL` | Sí | Supabase transaction pooler, puerto 6543. |
| `DIRECT_URL` | Sí | Session pooler, puerto 5432, para migraciones. |

### Autenticación y seguridad

| Variable | Obligatoria | Notas |
|---|---|---|
| `ENCRYPTION_KEY` | Sí | 64 hex; cifra credenciales y firma sesiones. |
| `ADMIN_EMAIL` | Sí | Cuenta inicial. |
| `ADMIN_PASSWORD` | Seed | Solo para crear el admin; no se versiona. |
| `OPERATOR_PASSWORD` | Seed | Solo para el operador demo. |

### IA

| Variable | Obligatoria | Notas |
|---|---|---|
| `GEMINI_API_KEY` | Sí | Texto, visión y audio. |
| `GEMINI_MULTIMODAL_MODEL` | No | `gemini-3.1-flash-lite`. |
| `GROQ_API_KEY` | No | Respaldo de texto/audio. |
| `OPENROUTER_API_KEY` | No | Respaldo. |

Los IDs de modelo retirados se migran automáticamente desde
`src/lib/ai/model-defaults.ts`. No hace falta editar la base al cambiar de modelo.

### WhatsApp

| Variable | Obligatoria | Notas |
|---|---|---|
| `WHATSAPP_PROVIDER` | Sí | `BAILEYS_QR` o `META_CLOUD_API`. |
| `WORKER_URL` | Baileys | URL pública del worker. |
| `WORKER_SECRET` | Baileys | Igual en Render y Vercel. |
| `WHATSAPP_SESSION_PERSIST` | Render | `true` para persistir en Supabase. |
| `WHATSAPP_SESSION_DIR` | No | `./data/whatsapp_session`. |
| `WHATSAPP_BATCH_DELAY_MS` | No | 2500 ms. |
| `AI_AUTO_RESUME_SECONDS` | No | 17 s. |

### Meta Cloud API (opcional)

`META_PHONE_NUMBER_ID`, `META_WABA_ID`, `META_SYSTEM_TOKEN`,
`META_WEBHOOK_VERIFY_TOKEN`, `META_APP_SECRET`.

También se pueden cargar desde **Canales → Credenciales Oficiales Cloud API**;
se guardan cifradas en la base.

### Integraciones opcionales

| Variable | Uso |
|---|---|
| `GOOGLE_MAPS_API_KEY` | Distancia real por carretera y ETA. Si falta, Haversine × 1.3. |
| `GOOGLE_CALENDAR_ID` | Agendamiento en Google Calendar. |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Credenciales del service account. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | OAuth de Google. |
| `SLACK_WEBHOOK_URL` / `WEBHOOK_URL` / `WEBHOOK_SECRET` | Notificaciones externas. |

### Despliegue

| Variable | Uso |
|---|---|
| `RUN_MIGRATIONS` | `true` solo en el contenedor web de Docker. |
| `SEED_DEMO` | **Nunca** `true` con datos reales. |

## Base de datos local

- `npm run dev` ejecuta `scripts/local-db.ts`, que levanta PostgreSQL de Prisma
  Dev en el puerto **5433** y luego Next.js en el 3000.
- Si el puerto 5433 ya está abierto, reutiliza esa base.
- Para usar Supabase en local, cambia `DATABASE_URL`/`DIRECT_URL` en `.env`.
- La base local puede contener pedidos reales: **no** ejecutes
  `prisma migrate reset` ni `npm run db:seed`.

## Migraciones

- Baseline: `prisma/migrations/20261110000000_init`.
- Cada cambio de schema va en una carpeta nueva:
  `prisma/migrations/YYYYMMDDHHMMSS_nombre/migration.sql`.
- Son **aditivas**: agregan tablas, columnas o índices; no borran datos.
- Aplicar en producción:

```bash
npx prisma migrate deploy
```

- Revisar el SQL antes de aplicar. Si una migración falla, corregir con otra
  migración; no editar una ya aplicada.

## Backups

- El `.env` real y los secretos viajan solo en un archivo cifrado con contraseña
  (7-Zip AES-256), nunca en el ZIP público.
- `TropiGO-AI-completo-*.7z`: código + `.env` + datos exportados. **No
  compartir.**
- `TropiGO-AI-codigo.zip`: solo código y documentación, sin secretos.
- Para respaldar la base local: `pg_dump` y guardar el `.sql` dentro del archivo
  cifrado.
- Supabase tiene sus propios backups según el plan contratado.

## Seguridad

### Autenticación y secretos

- Las sesiones y credenciales cifradas fallan cerrado si falta
  `ENCRYPTION_KEY` (o `SESSION_SECRET`): no hay claves por defecto en el
  código. El middleware responde `503` si el secreto no está configurado.
- Los JWT se verifican solo con `HS256` y fecha de expiración.
- `/api/auth/bootstrap` exige `BOOTSTRAP_SECRET` (si falta, `503`) y compara
  con tiempo constante. Genera uno con `openssl rand -hex 32` y no lo
  versiones.
- El webhook de Meta falla cerrado: el handshake GET compara en tiempo
  constante contra el token configurado (sin valor por defecto; si falta se
  genera uno aleatorio y se guarda cifrado) y el POST exige firma
  `x-hub-signature-256` válida; sin App Secret configurado responde `403`.
- La subida de archivos admin (`/api/admin/upload`) solo acepta imágenes
  JPG/PNG/WEBP/GIF de hasta 4 MB y valida también los `dataUrl`.
- Las sucursales (`/api/admin/merchants/[id]/branches/[branchId]`) verifican
  que la sucursal pertenezca al comercio de la ruta antes de editar o borrar.
- Las API privadas exigen sesión y rol con los helpers de
  `src/lib/auth/rbac.ts` y `src/lib/auth/guard.ts`. Los paneles validan la
  sesión en el servidor (`/dashboard`, layout) y el middleware solo cubre
  `/dashboard`, `/comercio`, `/repartidor` y `/cuenta`.
- El perfil del cliente (`/api/public/account/profile`) usa la sesión
  autenticada; ya no acepta un teléfono arbitrario por query/body.
- Las integraciones de Google OAuth firman el `state` con HMAC y exigen rol
  admin.

### Supabase y RLS

- RLS activo en las 54 tablas de `public` y sin políticas para `anon` /
  `authenticated`. La migración `20261216130000_rls_hardening` revocó grants
  de `anon`, `authenticated` y `PUBLIC` sobre tablas, secuencias y funciones,
  limpió los defaults para objetos futuros y reafirmó RLS.
- La app accede a los datos únicamente por Prisma desde el servidor. La clave
  `NEXT_PUBLIC_SUPABASE_ANON_KEY` es pública por diseño y no puede leer ni
  escribir tablas de `public` (responde `401`/`42501`).
- `SUPABASE_SERVICE_ROLE_KEY` no debe llevar prefijo `NEXT_PUBLIC` ni
  exponerse en el navegador.
- El event trigger `ensure_rls` activa RLS automáticamente en tablas nuevas de
  `public`.

### PWA, caché y cabeceras

- `public/sw.js` cachea solo estáticos públicos (`/_next/static/`, `/icons/`,
  `/images/`) y una página offline. **Nunca** cachea HTML autenticado, APIs ni
  respuestas con datos de clientes.
- `/sw.js` se sirve con `Cache-Control: no-store`; las imágenes e iconos
  públicos tienen caché larga con `stale-while-revalidate`.
- Se envían `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Content-Security-Policy: frame-ancestors 'none'`,
  `Permissions-Policy: camera=(), microphone=(), geolocation=(self)` y
  `Referrer-Policy: strict-origin-when-cross-origin`.

### Rate limiting y baja de cuenta

- `src/lib/auth/rate-limit.ts` limita por IP e identificador en login admin y
  cliente, OTP (envío y confirmación), recuperación y cambio de contraseña,
  registros públicos, pedidos de la app, reportes de pago, carreras, chat web,
  verificación por Supabase y seguimiento público (códigos correlativos). Es un
  límite en memoria por instancia: sirve como primera barrera en Vercel; si el
  tráfico crece, sustituirlo por un almacén compartido o WAF.
- `DELETE /api/public/account` y Perfil → **Eliminar mi cuenta** dan de baja
  la cuenta del cliente: exige `ELIMINAR`, bloquea con pedidos/carreras
  activos, borra PII y conserva pedidos cerrados anonimizados. Requisito de
  Play Store (`/eliminar-cuenta` es la URL pública de solicitud).

### Reglas operativas

- Si `ENCRYPTION_KEY` se filtra: rotarla en Vercel/Render y en `.env`. Las
  sesiones viejas quedan invalidadas y las credenciales cifradas deben volver a
  cargarse.
- Si una contraseña admin estuvo en Git: cambiarla y, si el repo fue público,
  asumir que quedó comprometida.
- No loguear tokens de acceso, códigos de verificación ni payloads con datos
  personales.
- Los tokens de rider/comercio van en la URL: tratarlos como credenciales.
- El CRM muestra el teléfono real del cliente, no el LID.
- La tarjeta pública de fidelidad enmascara el nombre.
- El repositorio puede ser público solo si no contiene secretos.
- El keystore de release y `android/keystore.properties` están en `.gitignore`.
  Ver `docs/operaciones/play-store.md`.

## Problemas frecuentes

| Síntoma | Causa | Acción |
|---|---|---|
| `P1001` no se puede conectar | URL/pooler incorrecto o IP bloqueada | Revisar `DATABASE_URL` y el proyecto Supabase. |
| `prepared statement already exists` | Pooler en modo transaction | Usar `?pgbouncer=true&connection_limit=1`. |
| Migración cuelga | `DIRECT_URL` mal o puerto 6543 | Usar el puerto 5432 para migraciones. |
| `Environment variable not found` | `.env` incompleto | Comparar con `.env.example`. |
| Sesión admin inválida | `ENCRYPTION_KEY` cambió | Volver a iniciar sesión; rotar si fue un leak. |
| Build Docker sin fuentes | Google Fonts bloqueado | Las fuentes son locales; no cambiar a Google Fonts. |
