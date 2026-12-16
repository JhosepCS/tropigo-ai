# scripts — utilidades y pruebas manuales

No hay suite de tests automática. Estos scripts se ejecutan a mano y varios
tocan la base de datos: revisa qué hacen antes de correrlos.

## Base de datos y datos

| Script | Uso |
|---|---|
| `local-db.ts` | Levanta PostgreSQL de Prisma Dev en el puerto 5433 (`npm run dev:db`). |
| `bootstrap-superadmin.ts` | Crea el primer `SUPERADMIN` de forma segura (sin contraseña hardcodeada). |
| `seed-delivery-zones.ts` | Carga zonas de delivery. |
| `seed-ivirgarzama-zones.ts` | Carga/normaliza zonas de Ivirgarzama desde `overpass-scan-raw.json`. |
| `seed-market-products.ts` | Carga el catálogo de Mercado TropiGO (idempotente por `order`). |
| `normalize-ivirgarzama-zones.ts` | Normaliza nombres/categorías de zonas. |
| `update-zone-categories.ts` | Actualiza categorías de zonas. |
| `fetch-overpass.ts` | Descarga datos de OpenStreetMap a `overpass-scan-raw.json`. |

> El seed principal (`npm run db:seed`) borra y recrea datos. **Nunca** lo uses
> sobre la base real.

## Pruebas manuales

| Script | Qué prueba |
|---|---|
| `test-ai-engine.ts` | Motor de IA y herramientas. |
| `test-ai-studio.ts` | Configuración de proveedores/modelos. |
| `test-auth-rbac.ts` | Login y permisos. |
| `test-customer-memory.ts` | Memoria por cliente (requiere BD). |
| `test-db-integrity.ts` | Integridad de datos. |
| `test-merchant-module.ts` | Comercios/catálogo. |
| `test-meta-whatsapp.ts` | Integración Meta. |
| `test-order-flow.ts` | Cotización, confirmación y estados. |
| `test-real-data-tools.ts` | Herramientas de IA con datos reales. |
| `test-whatsapp-real-flow.ts` | Flujo real de WhatsApp. |
| `run-test-with-db.ps1` | Ejecuta una prueba con la BD local. |

Recomendaciones:

- Usa una base de prueba, no producción.
- Algunos tests requieren `RUN_DB_TESTS=1`.
- Revisa el encabezado del script para variables y efectos.

## APK y Android

| Script | Uso |
|---|---|
| `build-apk.ps1` | Sincroniza Capacitor, compila, alinea, firma y copia a `public/tropigo.apk`. |
| `gen-avatar.js` | Genera el avatar de marca. |

## WhatsApp

| Script | Uso |
|---|---|
| `whatsapp-qr-page.cjs` | Página local en `127.0.0.1:3999` con el QR del worker. |
| `worker-forever.bat` | Corre el worker en una PC con reinicio automático (solo si Render está apagado). |
| `reset-whatsapp-session.ts` | Borra la sesión local de Baileys. Úsalo con cuidado: obliga a escanear QR. |

## Reglas

- No agregues credenciales a los scripts.
- No ejecutes seeds sobre datos reales.
- Si un script es de un solo uso, déjalo documentado aquí.
- Los scripts nuevos deben imprimir qué van a hacer y pedir confirmación si
  borran datos.
