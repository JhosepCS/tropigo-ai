# Mapa orientativo de Ivirgarzama (directorio de negocios)

Directorio para que un conductor nuevo (rider o mototaxista) se oriente en
Ivirgarzama: negocios y lugares del pueblo y del mercado con ubicación, logo,
teléfono, horarios, categoría y "Cómo llegar".

## Modelo de datos

- `MapPlace` (Prisma, migración `20261221120000_map_places`): `name`,
  `category`, `description`, `address`, `phone`, `logoUrl`, `latitude`,
  `longitude`, `hoursJson` (7 días `[{d,o,c,x}]`), `isActive`, `isVerified`,
  `source` (`BASE`/`MERCHANT`/`RIDER`/`STAFF`), `createdByRiderId`,
  `createdByUserId`.
- RLS activo y `REVOKE ALL` a `anon`/`authenticated`/`PUBLIC`: solo el servidor
  (Prisma) accede.
- Semilla de la migración: 278 POIs de `DeliveryZone` (`BASE`, sin verificar) y
  comercios con coordenadas (`MERCHANT`, verificados). Total: 279 lugares.

## Reglas y permisos

- **Staff OPS** (`SUPERADMIN`, `ADMIN`, `OPERATOR`): lectura con pausados,
  alta/edición completa, activar/verificar/eliminar.
- **Rider con sesión** (`RIDER`, `MOTOTAXISTA`, `ADMIN`, `SUPERADMIN` en la ruta
  de sesión): lee activos, crea y edita solo lo propio; no elimina ni modera.
- **Rider por token de acceso** (`/api/repartidor/acceso/[token]/places`): igual
  que rider con sesión (alta/edición propia; borrado 403).
- **Cliente (`CUSTOMER`)**: sin acceso a la API (403) y sin la sección.
- Duplicados: nombre normalizado + radio de 0.08 km (`409` con `existingId`).
- Validaciones en `src/lib/map/places.ts`: categorías, coordenadas dentro de
  Ivirgarzama, teléfono, horarios por día (hora Bolivia UTC-4), descripción
  acotada y logos (`data:image/(jpeg|png|webp)` ≤400 KB o URL `https` ≤600).
- Rate limiting de escrituras por IP + identificador (`mapPlaceWriteLimit`).
- Cuerpo JSON acotado a ~1 MB (`readJsonBody`).

## API

| Ruta | Métodos | Uso |
|---|---|---|
| `/api/admin/map-places` y `/api/admin/map-places/[id]` | GET, POST, PATCH, DELETE | CRM (`/dashboard/mapa`) y staff OPS. |
| `/api/repartidor/places` y `/api/repartidor/places/[id]` | GET, POST, PATCH | Rider con sesión (`/repartidor/mapa`). |
| `/api/repartidor/acceso/[token]/places` y `.../[id]` | GET, POST, PATCH | Panel del rider por token (pestaña Mapa). |
| `/api/public/map-place-logo/[id]` | GET | Sirve logos guardados como data URL con `Cache-Control` inmutable; el cliente agrega `?v=<updatedAt>`. |

## UI

- `src/components/map/places-directory.tsx`: mapa Leaflet con marcadores (logo
  o emoji), búsqueda, filtros por categoría y "Abiertos ahora", orden por
  distancia, "Mi GPS", ficha con horarios/estado/teléfono/WhatsApp/Cómo llegar,
  alta/edición/eliminación según permisos y manejo de 409.
- `place-form-sheet.tsx` + `place-location-picker.tsx` + `place-logo.tsx`:
  formulario con selector de ubicación, logos comprimidos en el cliente (JPEG,
  ≤400 KB) y vista previa.
- Superficies: pestaña **Mapa** en el panel del rider por token, ruta
  `/repartidor/mapa` (rider con sesión) y `/dashboard/mapa` ("Mapa & Directorio"
  en `src/lib/dashboard/sections.ts`).
- Los tooltips escapan el nombre del lugar antes de pasarlo a Leaflet.

## Verificación

- `npx tsc --noEmit` y `npm run build` OK tras el commit `4bd2906`.
- QA local (API + navegador): permisos por rol, logos públicos cacheados,
  duplicados 409, rate limit 429, alta/edición/eliminación desde UI, 279
  marcadores base y cero excepciones JS.
- Producción: `/api/public/map-place-logo/<id>` responde 404 JSON con
  `nosniff` para logos inexistentes; APIs privadas responden 401 y páginas 307
  al login sin sesión.

Ver también: `docs/estado-actual.md`, `docs/operaciones/entorno-y-datos.md`.
