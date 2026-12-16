# 🌴 TropiGO AI

Delivery, mandados y mototaxi para **Ivirgarzama** (Trópico de Cochabamba,
Bolivia). Atiende por WhatsApp y chat web, cotiza con precios reales, asigna
riders, cobra por QR/billetera y fideliza con una tarjeta de sellos.

> Documentación completa: [`docs/README.md`](docs/README.md).
> Guía para agentes de IA: [`AGENTS.md`](AGENTS.md).

## Stack

- **Web/CRM:** Next.js 15 (App Router) + React 19 + TypeScript + Tailwind.
- **Datos:** PostgreSQL en Supabase + Prisma.
- **IA:** Gemini 3.1 Flash Lite (texto, visión y audio); Groq/OpenRouter de respaldo.
- **WhatsApp:** worker Baileys en Render (modo actual) o Meta Cloud API.
- **Web:** Vercel.
- **Móvil:** una APK cliente (`bo.tropigo.app`) con WebView a `/pedir`.

## Empezar en local

```bash
npm install
cp .env.example .env      # completar las claves reales
npm run dev               # BD local (5433) + web (3000)
```

- Panel: <http://localhost:3000>
- Usuario inicial: `admin@tropigo.bo`
- Contraseña: la definida en `ADMIN_PASSWORD` (no se versiona).
- El seed exige `ADMIN_PASSWORD` y `OPERATOR_PASSWORD`; no hay contraseñas
  hardcodeadas.
- El worker de WhatsApp vive en Render. Para levantarlo en local, usa
  `npm run dev:full` solo si el worker remoto está apagado.

> ⚠️ La BD local del puerto 5433 puede contener pedidos reales. **Nunca**
> ejecutes `prisma migrate reset` ni el seed sobre ella.

### Verificación

```bash
npx tsc --noEmit
npm run build
```

## Documentación

| Tema | Documento |
|---|---|
| Arquitectura, capas y flujos | [`docs/arquitectura.md`](docs/arquitectura.md) |
| Estado actual y pendientes | [`docs/estado-actual.md`](docs/estado-actual.md) |
| Reglas de pedidos, fidelidad, tarifas y pagos | [`docs/reglas-negocio.md`](docs/reglas-negocio.md) |
| Sistema visual y referencia PedidosYa | [`docs/ux.md`](docs/ux.md) |
| Despliegue (Vercel, Render, Docker, APK) | [`docs/operaciones/despliegue.md`](docs/operaciones/despliegue.md) |
| WhatsApp, worker y LID | [`docs/operaciones/whatsapp.md`](docs/operaciones/whatsapp.md) |
| Variables de entorno y backups | [`docs/operaciones/entorno-y-datos.md`](docs/operaciones/entorno-y-datos.md) |
| Montar el proyecto en otra PC | [`docs/operaciones/primeros-pasos.md`](docs/operaciones/primeros-pasos.md) |
| Segundo cerebro (Obsidian) y skills de OpenCode | [`docs/segundo-cerebro.md`](docs/segundo-cerebro.md) |

## Despliegue rápido

```
Vercel (Next.js) ─────► Supabase (PostgreSQL)
        ▲                       ▲
Meta Cloud API / worker Baileys ┘
```

1. **Vercel:** importa el repo, framework Next.js y carga las variables de
   `.env.example`. El dominio estable es `https://tropigo-ai.vercel.app`.
2. **Supabase:** `DATABASE_URL` por el pooler (6543) y `DIRECT_URL` para
   migraciones (5432). Aplica con `npx prisma migrate deploy`.
3. **Render:** solo para el worker Baileys. Lee `render.yaml`; el health check
   es `/health` y el keep-alive vive en `.github/workflows/`.
4. **APK:** `powershell -ExecutionPolicy Bypass -File scripts/build-apk.ps1`
   deja el archivo en `public/tropigo.apk`.

Detalle paso a paso en [`docs/operaciones/despliegue.md`](docs/operaciones/despliegue.md).

## Seguridad

- Nunca subas `.env`, tokens, contraseñas ni claves.
- `ENCRYPTION_KEY` (64 hex) cifra credenciales y firma sesiones. Si se filtra,
  rótala en Vercel/Render y en el `.env`.
- El seed borra y recrea datos: úsalo solo en una base vacía.
- El repositorio puede ser público solo si no contiene secretos.
- El modo Baileys usa un número personal; para producción se recomienda Meta
  Cloud API.

## Estructura rápida

```
src/app/        Rutas y UI (cliente, CRM, paneles por token, APIs)
src/lib/        Lógica de negocio (pedidos, pagos, fidelidad, IA, geo)
src/components/ Componentes compartidos
src/worker/     Worker Baileys de Render
prisma/         Schema y migraciones
scripts/        Seeds, pruebas, APK y BD local
docs/           Documentación detallada
```
