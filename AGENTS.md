# AGENTS.md — Guía para agentes de IA

TropiGO AI es una app **real** de delivery, mandados y mototaxi para Ivirgarzama
(Trópico de Cochabamba, Bolivia). Hay pedidos, pagos, riders y clientes reales:
los cambios deben ser quirúrgicos y verificables.

> Este archivo se carga en cada sesión. La documentación detallada vive en
> `docs/`. Lee **solo** el documento que necesites; no cargues todo.

## Stack y URLs

- **Web/CRM:** Next.js 15 (App Router) + React 19 + TypeScript + Tailwind.
- **Datos:** PostgreSQL en Supabase + Prisma ORM.
- **IA:** Gemini 3.1 Flash Lite (texto, visión y audio); Groq y OpenRouter de respaldo.
- **WhatsApp:** worker Baileys en Render (modo actual). Meta Cloud API opcional.
- **APK:** una sola app cliente `bo.tropigo.app`, WebView a `/pedir`.
- **Producción:** https://tropigo-ai.vercel.app
- **Worker:** https://tropigo-whatsapp-worker.onrender.com
- **Repo:** https://github.com/JhosepCS/tropigo-ai

## Comandos

```bash
npm install
npm run dev          # BD local (5433) + web (3000), sin worker
npm run dev:full     # agrega el worker local (solo si Render está apagado)
npm run dev:worker   # solo worker Baileys
npm run build        # prisma generate + next build
npm start            # servidor de producción
npx tsc --noEmit     # verificación de tipos
npx prisma migrate deploy
npx prisma studio
```

Verificación mínima antes de commit:

```bash
npx tsc --noEmit
npm run build
```

## Mapa del repositorio

| Ruta | Qué contiene |
|---|---|
| `src/app/` | Rutas y UI (App Router). `api/` tiene ~111 endpoints REST. |
| `src/app/pedir/` | App cliente: catálogo, carrito y checkout. |
| `src/app/dashboard/` | CRM administrativo (pedidos, clientes, comercios, IA, ajustes). |
| `src/app/repartidor/acceso/[token]/` | Panel del rider por enlace de WhatsApp. |
| `src/app/comercio/acceso/[token]/` | Panel de cocina del comercio por enlace. |
| `src/app/seguimiento/[id]/` | Seguimiento público de pedido o carrera. |
| `src/lib/` | Lógica de negocio del servidor (ver `src/lib/README.md`). |
| `src/components/` | Componentes compartidos (`ui/`, `map/`, `pedir/`, etc.). |
| `src/worker/` | Worker Baileys que corre en Render (ver `src/worker/README.md`). |
| `prisma/` | Schema y migraciones (ver `prisma/README.md`). |
| `scripts/` | Seeds, pruebas manuales, APK y BD local (ver `scripts/README.md`). |
| `android/` | Proyecto Capacitor/Android de la APK. |
| `docs/` | Documentación detallada. Empieza por `docs/README.md`. |

## Reglas que no se negocian

1. **No tocar** `src/app/design-system` ni cambiar la paleta sin pedido explícito.
2. **Nunca** ejecutar `prisma migrate reset` ni `npm run db:seed` sobre datos
   reales. Las migraciones nuevas son aditivas.
3. **No commitear** `.env`, tokens, contraseñas ni claves. `.env.example` solo
   lleva nombres y valores de ejemplo.
4. **Un solo worker activo.** El asistente vive en Render; no levantes el worker
   local si `WORKER_URL` apunta al de Render (conflicto 440 y respuestas dobles).
5. **Fidelidad:** la primera ruleta se desbloquea en el servicio 7 y **no**
   reinicia sellos; la ruleta final (servicio 11) sí reinicia la tarjeta.
   Un sello por pedido `ENTREGADO` y, si está activo, por carrera `FINALIZADO`.
6. **WhatsApp LID:** antes de enviar en frío, resolver el destinatario con
   `Customer.whatsappLid`, luego `sock.onWhatsApp()` y por último el JID
   telefónico. Un `bad-request` casi siempre es un LID no resuelto.
7. **Checkout:** los precios se recalculan en el servidor. El total, el envío y
   el método de pago deben verse antes de confirmar. Nunca confiar en montos
   enviados por el cliente.
8. **UI:** mobile-first, textos ≥ 11 px, toques ≥ 44 px, foco visible, sin
   degradados/sombras/animaciones excesivas. Paleta y reglas en `docs/ux.md`.
9. **Una sola APK.** Los trabajadores usan la misma app con sus enlaces por
   token. No crear una APK separada sin pedido explícito.
10. **No reconstruir** el proyecto ni eliminar funcionalidades existentes.
    Prefiere cambios pequeños, reversibles y con verificación.

## Segundo cerebro (Obsidian) — OpenCode y Antigravity

La bóveda `C:\Users\CARRASCO\Documents\Obsidian Vault\Tropigo` es el índice de
contexto, decisiones, pendientes y sesiones. OpenCode y Antigravity comparten la
misma bóveda y la skill global `segundo-cerebro-tropigo`. La fuente de verdad
sigue siendo el código y `docs/` (ver `docs/segundo-cerebro.md`).

- **Al empezar:** lee `AGENTS.md` de la bóveda y `00 Inicio/Inicio.md`; busca tu
  tarea en `00 Inicio/Mapa de contexto.md` y abre **solo** la nota indicada. Si
  necesitas detalle, abre el `fuente:` del frontmatter en el repo. No leas toda
  la bóveda ni todo `docs/`.
- **Al terminar:** si tomaste una decisión, crea nota en `05 Decisiones/` con la
  plantilla, enlázala en `00 Inicio/Inicio.md` y anota una línea en
  `00 Inicio/Registro de cambios.md`; si hubo aprendizaje, agrega nota en
  `06 Sesiones/`; si hay pendiente nuevo, actualiza
  `04 Operaciones/Pendientes operativos.md`. Reglas de negocio/deuda técnica se
  actualizan primero en `docs/` del repo (mismo commit).
- **Respuesta final:** una línea indicando qué guardaste en la bóveda.
- **Nunca** guardes secretos, contraseñas, tokens, API keys ni cadenas de
  conexión en la bóveda ni en docs. No borres notas sin permiso.
- En Antigravity la regla always-on es `.agents/rules/tropigo-segundo-cerebro.md`
  (archivo no versionado en git, igual que `.agents/rules/tropigo-identidad-ux.md`).

## Documentación: lee solo lo necesario

| Si necesitas… | Lee… |
|---|---|
| Orientarte en el código, capas y flujos | `docs/arquitectura.md` |
| Saber qué está hecho y qué falta | `docs/estado-actual.md` |
| Tocar el mapa orientativo o registrar negocios | `docs/operaciones/mapa-orientativo.md` |
| Tocar pedidos, fidelidad, tarifas, pagos o liquidaciones | `docs/reglas-negocio.md` |
| Diseñar o ajustar una pantalla | `docs/ux.md` |
| Desplegar, migrar o compilar la APK | `docs/operaciones/despliegue.md` |
| Publicar o actualizar la app en Play Store | `docs/operaciones/play-store.md` |
| WhatsApp, worker, LID o keep-alive | `docs/operaciones/whatsapp.md` |
| Despacho automático, ofertas y excepciones | `docs/operaciones/despacho-automatico.md` |
| Variables de entorno, Supabase o backups | `docs/operaciones/entorno-y-datos.md` |
| Montar el proyecto en otra PC | `docs/operaciones/primeros-pasos.md` |
| Ver planes de trabajo o el refactor pendiente | `docs/planes/` |
| Contexto histórico (noviembre 2026) | `docs/archivo/` |
| Segundo cerebro (bóveda Obsidian compartida por OpenCode y Antigravity) | `docs/segundo-cerebro.md` |

## Convenciones de código

- TypeScript `strict`; alias `@/*` → `src/*`.
- Server Components por defecto; `"use client"` solo para interacción.
- La lógica de negocio va en `src/lib/<dominio>/`. Las rutas API solo validan,
  autentican y orquestan; no duplican reglas.
- Validar entradas con Zod cuando el módulo ya lo usa. Respuestas JSON
  consistentes (`{ ok: true, ... }` o `{ error: "..." }`).
- UI en español; el schema y los campos existentes se mantienen como están
  (no renombrar tablas ni columnas por estética).
- Reutilizar `src/components/ui` y las clases del sistema visual. No crear un
  segundo design system.
- Evitar `any` nuevo. Tipar props, retornos y errores.
- No agregar dependencias sin justificar peso, mantenimiento y build Docker.
- Comentarios solo para decisiones no obvias; el código debe explicarse solo.

## Pendientes operativos (diciembre 2026)

- **Worker en Render y QR:** Render sigue en `868c85f` (`version:
  "2026-12-qr-version"`, `baileysConnected: false`). Hacer Manual Deploy →
  Deploy latest commit, confirmar `/health` (`version:
  "2026-12-options-version"`, `pendingOptions`) y escanear el QR con el
  teléfono del `57770679` usando `npm run qr:page` (lee el QR de Supabase).
- **GPS real del rider:** el rider demo sigue con coordenadas `null`. Se activa
  desde un teléfono con la APK release `1.3`, permisos concedidos y “Entrar en
  línea y compartir GPS”. No se puede activar en remoto.
- **Render Auto-Deploy:** confirmar que quede activado; varios commits no se
  desplegaron solos y el deploy se hizo manual. Vercel sí despliega solo al
  push a `main`.
- **Seguridad:** `ADMIN_PASSWORD` fue rotada el 2026-12-22 en BD y `.env`
  local (contraseña fuera del repo, 130 sesiones cerradas); falta actualizar
  la variable de Vercel (solo seed, sin efecto en runtime). `WORKER_SECRET`
  local está vacío; en producción debe coincidir en Render y Vercel. No
  guardar secretos en docs ni bóveda.
- **Play Store:** AAB/APK `1.3` (`versionCode 4`) firmados con upload key
  fuera del repo y `assetlinks.json` actualizado. Falta subir el AAB a Play
  Console y agregar la huella SHA-256 de Play App Signing.
- **Brevo SMTP y Google OAuth:** el código está listo; faltan cuentas y
  habilitar los proveedores en Supabase (`docs/operaciones/correo-y-google.md`).
- **Meta Cloud API:** cargar credenciales oficiales cuando exista empresa
  verificada; Baileys queda como respaldo.
- **Cola de excepciones:** vacía (15 pedidos demo `RECIBIDO` cerrados vía API
  con historial). Quedan 7 pedidos demo antiguos activos en otros estados, sin
  tocar; confirmar si se cancelan.
