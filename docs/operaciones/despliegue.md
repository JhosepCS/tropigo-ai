# Despliegue

Producción usa tres piezas: **Vercel** (Next.js), **Supabase** (PostgreSQL) y
**Render** (worker Baileys). Docker/GHCR y la APK son canales alternativos.

## Ambientes

| Ambiente | Web | Worker | Base de datos |
|---|---|---|---|
| Local | `next dev` :3000 | `src/worker` :3001 (opcional) | PostgreSQL local :5433 o Supabase |
| Producción | Vercel | Render | Supabase |

## 1. Vercel (web y APIs)

- Proyecto importado desde `JhosepCS/tropigo-ai`.
- `vercel.json` fija:
  - `framework: nextjs`
  - `installCommand: npm ci`
  - `buildCommand: prisma generate && next build`
  - región `iad1` (cerca de Supabase us-east-1)
  - `Cache-Control: no-store` para `/api/*`
- Variables mínimas: `DATABASE_URL`, `DIRECT_URL`, `APP_URL`, `ENCRYPTION_KEY`,
  `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `GEMINI_API_KEY`, `WHATSAPP_PROVIDER`,
  `WORKER_URL`, `WORKER_SECRET`.
- El dominio estable es `https://tropigo-ai.vercel.app`. Las URLs de deployment
  (`tropigo-xxxx.vercel.app`) son otro origen y no comparten cookies.

Checklist:

1. `npx tsc --noEmit` y `npm run build` en local.
2. Push a `main` (o deploy manual desde Vercel).
3. Verificar `/login` y `/api/health` si existe.
4. Probar un flujo crítico: `/pedir` → pedido → seguimiento.

## 2. Supabase (base de datos)

- `DATABASE_URL`: transaction pooler, puerto **6543**, con
  `?pgbouncer=true&connection_limit=1`.
- `DIRECT_URL`: session pooler, puerto **5432**, para migraciones.
- El baseline es `prisma/migrations/20261110000000_init`.
- Aplicar migraciones:

```bash
npx prisma migrate deploy
```

- **Nunca** `prisma migrate reset` ni `db:seed` sobre producción.
- Las migraciones nuevas son aditivas y van en una carpeta nueva
  `prisma/migrations/YYYYMMDDHHMMSS_nombre/migration.sql`.

## 3. Render (worker Baileys)

`render.yaml` define:

| Campo | Valor |
|---|---|
| Servicio | `tropigo-whatsapp-worker` |
| Runtime | Node |
| Plan | Free |
| Región | Ohio |
| Build | `npm ci --include=dev` |
| Start | `npm run start:worker` |
| Health | `/health` |
| Auto-Deploy | `true` (confirmar en el dashboard) |

- El plan free duerme tras ~15 minutos sin tráfico.
  `.github/workflows/keep-worker-awake.yml` hace ping cada 5 minutos.
- Se recomienda un monitor externo (cron-job.org/UptimeRobot) por si GitHub
  retrasa los cron.
- La sesión de Baileys se guarda en Supabase
  (`WHATSAPP_SESSION_PERSIST=true`), no en disco.
- **Un solo worker activo.** Si `WORKER_URL` apunta a Render y el worker local
  está encendido, se produce el conflicto 440. `npm run dev` no levanta worker.
- Variables sensibles (`DATABASE_URL`, `DIRECT_URL`, `GEMINI_API_KEY`,
  `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `ENCRYPTION_KEY`, `WORKER_SECRET`) se
  cargan en el dashboard con `sync: false`.

### Auto-Deploy

`render.yaml` tiene `autoDeploy: true`, pero varios commits no se desplegaron
solos. Si vuelve a pasar:

1. Revisar **Settings → Auto-Deploy** en el servicio de Render.
2. Verificar que la rama sea `main` y que el repo sea accesible.
3. Forzar **Manual Deploy → Deploy latest commit**.
4. Confirmar en `/health` que `commit` coincide con el SHA esperado.

## 4. Docker y GHCR (opcional)

- `Dockerfile` multi-stage (Node 22 Alpine) construye Next.js y sirve web o
  worker con la misma imagen.
- `docker-compose.yml` levanta:
  - `web`: migraciones automáticas (`RUN_MIGRATIONS=true`), puerto 3000.
  - `worker`: `npx tsx src/worker/index.ts`, puerto 3001, volumen de sesión.
- GitHub Actions `.github/workflows/deploy.yml` publica en GHCR en cada push a
  `main` (`latest` + SHA corto).

```bash
docker compose up -d --build
```

No hay Docker en la PC principal; la imagen se valida en GitHub Actions.

## 5. APK Android

- Paquete: `bo.tropigo.app`.
- `capacitor.config.ts` usa `webDir: "android-shell"` y carga
  `https://tropigo-ai.vercel.app/pedir`.
- Endurecimiento: `server.cleartext: false`, `android.allowMixedContent:
  false`, `usesCleartextTraffic="false"` y `allowBackup="false"` en
  `AndroidManifest.xml`.
- Guía completa de firma release, AAB, Play Console y `assetlinks`:
  [`play-store.md`](play-store.md).
- Compilar y publicar (build debug para pruebas internas):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-apk.ps1
```

- El script:
  1. Sincroniza Capacitor.
  2. Compila `assembleDebug`.
  3. Re-alinea con `zipalign` (AGP 8.13 inserta relleno de 64 KB).
  4. Firma con el keystore de debug.
  5. Copia el APK a `public/tropigo.apk`.

> Para producción usa el flujo release de `docs/operaciones/play-store.md`
> (`bundleRelease` + `assembleRelease`): lee `android/keystore.properties`, que
> no se versiona, y firma con la upload key definitiva.

- App Links en `public/.well-known/assetlinks.json` para `/repartidor/acceso`,
  `/comercio/acceso`, `/trabajadores` y `/seguimiento` (huellas debug y upload
  key de release).
- Si cambia el keystore, actualizar la huella SHA-256 del assetlinks.
- Versión actual: `versionCode 4` (`1.3`); AAB y APK release firmados en la
  carpeta `Keys` del usuario, fuera del repositorio.

## 6. Orden de un release

1. `git status` limpio y rama actualizada.
2. `npx tsc --noEmit`.
3. `npm run build`.
4. Si hay migración: revisar el SQL y aplicar `npx prisma migrate deploy`.
5. Push a `main`.
6. Confirmar deploy de Vercel y de Render.
7. Verificar `/health` del worker: `baileysConnected`, `connectedPhone`,
   `commit`, `lastOutboundAt`.
8. Probar un flujo crítico en producción.

## 7. Rollback

- **Vercel:** redeploy del deployment anterior desde el dashboard.
- **Render:** Manual Deploy del commit anterior; el worker reconecta solo.
- **Base de datos:** las migraciones son aditivas. No hay “down” automático:
  si un cambio de schema rompe, se corrige con una migración nueva.
- **APK:** volver a compilar desde el commit anterior y reemplazar
  `public/tropigo.apk`.

## 8. Fallas frecuentes

| Síntoma | Causa probable | Acción |
|---|---|---|
| `Could not resolve host` al hacer push | DNS intermitente | `ipconfig /flushdns` y reintentar. |
| Vercel sirve un commit viejo | Deploy no disparado | Redeploy manual y revisar integración GitHub. |
| Render no actualiza | Auto-Deploy apagado | Revisar Settings y hacer Manual Deploy. |
| Worker conectado pero no envía | `WORKER_SECRET` distinto | Igualar el valor en Render y Vercel. |
| `bad-request` al enviar | LID no resuelto | Ver `operaciones/whatsapp.md`. |
| Cookies de sesión se pierden | Dominio de deployment distinto | Usar el dominio estable. |
| Build Docker sin fuentes | Google Fonts bloqueado | Las fuentes son locales (`next/font/local`). |
