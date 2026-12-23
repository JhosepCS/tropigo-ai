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
  o emoji), búsqueda, barra destacada **“Solo ver”**, “Abiertos ahora”,
  categorías, orden por distancia, “Mi GPS”, lista paginada (40), ficha con
  horarios/estado/teléfono/WhatsApp/Cómo llegar, alta/edición/eliminación según
  permisos y manejo de 409.
- **Filtros rápidos “Solo ver”** (sin migración ni altas): se derivan en
  `src/lib/map/places.ts` (`matchesMapPlaceQuickFilter`) y son excluyentes con
  las categorías. Con los 279 lugares actuales muestran **Restaurantes 30**
  (categoría `RESTAURANTE`), **Farmacias 20** (nombre normalizado con
  farmacia/farma/botica/drogueria; hoy los 20 son de categoría `HOSPITAL`) y
  **Licorerías 5** (nombre normalizado con licorería/licor/vino/cervecería/
  chichería). No se agregan lugares, no se crea la categoría `LICORERIA` y no se
  modifican registros de `MapPlace`.
- `src/components/map/customer-location-picker.tsx`: selector de ubicación del
  cliente en `/pedir` (se carga con `next/dynamic` al abrir el modal). Pantalla
  completa estilo Google Maps: pin central, búsqueda de zonas, GPS (límite
  30 km), puntos frecuentes con coordenadas reales, dirección editable,
  referencia automática, tarifa de envío y confirmación. Al confirmar guarda
  `address`, `coord` y `confirmedLocation` en `localStorage`
  (`tropigo.customer`) y hace `PATCH` a `/api/public/customer-auth/me` si hay
  sesión. Reemplaza solo el modal de dirección del cliente; los mapas de
  viajes, envíos, seguimiento y panel rider siguen usando
  `IvirgarzamaInteractiveMap`.
- `place-form-sheet.tsx` + `place-location-picker.tsx` + `place-logo.tsx`:
  formulario con selector de ubicación, logos comprimidos en el cliente (JPEG,
  ≤400 KB), vista previa y emoji derivado por filtro (💊 farmacias, 🍺
  licorerías). `PlaceFormSheet` se importa con `next/dynamic`.
- Superficies: pestaña **Mapa** en el panel del rider por token, ruta
  `/repartidor/mapa` (rider con sesión) y `/dashboard/mapa` ("Mapa & Directorio"
  en `src/lib/dashboard/sections.ts`).
- Los tooltips escapan el nombre del lugar antes de pasarlo a Leaflet.

## Baja señal y rendimiento

- `initialPlaces` se renderiza en el servidor en `/repartidor/mapa` y
  `/dashboard/mapa`: la primera pintura ya trae el directorio (279 lugares) sin
  esperar un `fetch` extra; si la consulta falla, el cliente sigue con caché o
  red.
- El directorio guarda una copia en `localStorage` bajo
  `tropigo.map-directory.v1:<hash del endpoint>` (el token nunca va en la clave)
  y la pinta al instante mientras revalida en segundo plano
  (stale-while-revalidate), con aviso “Actualizando…”, estado sin conexión y
  botón “Reintentar”.
- `PlacesDirectory` en la pestaña Mapa del panel por token (`rider-access-client`)
  y el formulario `PlaceFormSheet` se cargan con `next/dynamic` al abrirse, no
  en la carga inicial del panel.
- El CSS de Leaflet se importa localmente en `src/app/layout.tsx`
  (`leaflet/dist/leaflet.css`); se quitó la inyección desde `unpkg.com` en los
  tres componentes. Los tiles de Google usan `hl=es`, `updateWhenIdle: true` y
  `keepBuffer: 1`; el directorio y el selector del cliente muestran aviso y
  “Reintentar” si fallan los tiles.
- Sin dependencias nuevas. Build de producción: chunk dinámico del selector
  ~15.8 KB, chunk dinámico del directorio ~42.8 KB (solo al usarse) y CSS local
  con Leaflet de ~10.6 KB.

## Verificación

- `npx tsc --noEmit` y `npm run build` OK tras el commit `4bd2906`.
- QA local (API + navegador): permisos por rol, logos públicos cacheados,
  duplicados 409, rate limit 429, alta/edición/eliminación desde UI, 279
  marcadores base y cero excepciones JS.
- Producción: `/api/public/map-place-logo/<id>` responde 404 JSON con
  `nosniff` para logos inexistentes; APIs privadas responden 401 y páginas 307
  al login sin sesión.
- `0c732c9` (filtros, caché baja señal y selector cliente): `npx tsc --noEmit`
  y `npm run build` OK en limpio. Conteos de filtros verificados en solo
  lectura contra los 279 lugares reales: 30 restaurantes, 20 farmacias y 5
  licorerías. QA local en navegador móvil: HTML SSR con los 279 lugares, 279
  marcadores, filtros 30/20/5, búsqueda, “Abiertos ahora”, ficha y formulario
  dinámico; con red simulada caída y caché local, el directorio pintó 279
  lugares en ~250 ms con aviso de sin conexión y “Reintentar”. Selector del
  cliente probado a 320 y 360 px: punto frecuente, búsqueda de zona, toque en
  el mapa, GPS simulado, dirección manual conservada, tarifa Bs 10.00, Escape y
  volver sin guardar, y confirmación guardando `localStorage`; 0 errores de
  consola y sin peticiones a unpkg. Producción tras el deploy: `/pedir` 200,
  chunk del selector 200, CSS global con `.leaflet-container`, cabeceras
  `nosniff`/`DENY` y APIs privadas 401/404.

Ver también: `docs/estado-actual.md`, `docs/operaciones/entorno-y-datos.md`.
