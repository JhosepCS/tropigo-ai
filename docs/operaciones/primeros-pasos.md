# Primeros pasos en una PC nueva

Guía para clonar TropiGO y tenerlo corriendo sin romper producción.

## 1. Requisitos

- Node.js 22 LTS y npm.
- Git.
- Opcional: Android Studio + JDK 17 para compilar la APK.
- Opcional: Docker Desktop (no es necesario para desarrollo normal).

No instales PostgreSQL: la base real vive en Supabase y la local la levanta
`prisma dev` en el puerto 5433.

## 2. Clonar e instalar

```bash
git clone https://github.com/JhosepCS/tropigo-ai.git
cd tropigo-ai
npm install
```

`postinstall` ejecuta `prisma generate`.

## 3. Configurar el entorno

1. Copia `.env.example` a `.env`.
2. Pide el `.env` real al responsable del proyecto (viaja cifrado, nunca por
   Git).
3. Verifica que `DATABASE_URL` y `DIRECT_URL` apunten a Supabase.
4. Si vas a usar la base local:

```env
DATABASE_URL="postgres://postgres:postgres@localhost:5433/template1?sslmode=disable&pgbouncer=true"
DIRECT_URL="postgres://postgres:postgres@localhost:5433/template1?sslmode=disable"
```

> El `.env` real contiene secretos. No lo subas, no lo pegues en chats y no lo
> incluyas en capturas.

## 4. Arrancar

```bash
npm run dev        # BD local + web, sin worker
```

- Web: <http://localhost:3000>
- Login: el email de `ADMIN_EMAIL`.
- Contraseña: la de `ADMIN_PASSWORD` (no está en el repo).

Si necesitas el worker de WhatsApp en local (solo si el de Render está apagado):

```bash
ALLOW_LOCAL_WORKER=true npm run dev:full
```

Nunca tengas el worker local y el de Render conectados al mismo número.

## 5. Verificar

```bash
npx tsc --noEmit
npm run build
```

Prueba mínima:

1. Abrir `/pedir` y armar un carrito.
2. Confirmar un pedido de prueba.
3. Ver `/seguimiento/[id]`.
4. Abrir `/dashboard` y revisar el pedido.
5. Si tocaste WhatsApp, revisar `/health` del worker.

## 6. Base de datos

- No ejecutes `prisma migrate reset` ni `npm run db:seed` sobre datos reales.
- Para crear el primer admin de una base vacía:

```bash
npx tsx scripts/bootstrap-superadmin.ts admin@tudominio.com "Nombre" "ContraseñaFuerte"
```

- Para aplicar migraciones: `npx prisma migrate deploy`.
- Para explorar datos: `npx prisma studio`.

## 7. APK (opcional)

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-apk.ps1
```

El APK queda en `public/tropigo.apk`. Requiere Android SDK y el keystore de
debug configurado como en el proyecto original.

## 8. Dónde seguir

| Necesitas… | Lee… |
|---|---|
| Entender el código | `docs/arquitectura.md` |
| Saber qué está hecho | `docs/estado-actual.md` |
| Desplegar | `docs/operaciones/despliegue.md` |
| WhatsApp | `docs/operaciones/whatsapp.md` |
| Variables y backups | `docs/operaciones/entorno-y-datos.md` |
| Reglas de negocio | `docs/reglas-negocio.md` |
| UI | `docs/ux.md` |

## 9. Seguridad

- Las credenciales viejas que estuvieron en archivos del repo deben rotarse.
- No compartas el `.env` ni el backup completo.
- Si el repositorio fue público, revisa el historial de Git y rota las claves
  afectadas.
