# Plan de refactor modular

Objetivo: reducir el costo de lectura para humanos e IA sin cambiar el
comportamiento. No es un rediseño ni una reescritura. Cada extracción debe ser
un commit pequeño, verificable y reversible.

## Diagnóstico

| Archivo | Líneas | Problema |
|---|---:|---|
| `src/app/pedir/pedir-client.tsx` | ~5.000 | UI, estado, storage, formato, tracking y checkout en un archivo. |
| `src/worker/index.ts` | ~3.000 | Conexión, recepción, IA, menús, media, endpoints HTTP y envío. |
| `src/app/repartidor/acceso/[token]/rider-access-client.tsx` | ~2.100 | Varias pestañas y lógica de ofertas en un archivo. |
| `src/lib/orders/order-service.ts` | ~1.800 | Cotización, confirmación, consultas, estados y asignación. |
| `src/app/dashboard/ia/ia-client.tsx` | ~1.700 | Configuración, pruebas y proveedores. |
| `src/lib/loyalty/service.ts` | ~1.500 | Sellos, premios, QR, canje y consultas. |

Un archivo de 5.000 líneas obliga a leer decenas de miles de tokens para cambiar
un botón. La meta no es “archivos pequeños por moda”, sino **límites claros**:

- Componente de UI: < 400 líneas.
- Hook/estado de pantalla: < 300 líneas.
- Servicio de dominio: < 600 líneas.
- Módulo del worker: < 500 líneas.
- Ruta API: < 150 líneas (orquestación).

## Reglas del refactor

1. **Cero cambios de comportamiento** en cada extracción. Si hay un bug, se
   arregla en un commit aparte.
2. **Un módulo por commit.** No mezcles mudanza de código con features.
3. **Mantén los exports públicos.** Usa un `index.ts` que reexporte mientras
   dure la transición.
4. **Verifica siempre:**

```bash
npx tsc --noEmit
npm run build
```

5. **Prueba el flujo real** afectado (checkout, rider, worker, etc.).
6. **No toques** `prisma/schema.prisma` ni `src/app/design-system` en este plan.
7. **No renombres** rutas, campos ni contratos de API.

## Fase 1 — Documentación y convenciones (hecha)

- `AGENTS.md` corto y `docs/` indexado.
- READMEs por módulo (`src/lib`, `src/app`, `src/worker`, `prisma`, `scripts`).
- Reglas de negocio y UX documentadas.

## Fase 2 — `pedir-client.tsx`: extraer lo puro (bajo riesgo)

Mover, sin cambiar lógica:

```
src/app/pedir/lib/
  types.ts          # Product, Merchant, Zone, CartItem, SavedOrder...
  format.ts         # formatBs, formatOrderDate, statusTone, orderStatusLabel
  storage.ts        # CUSTOMER_STORAGE_KEY, ORDERS_STORAGE_KEY, load/save
  catalog.ts        # categoryEmoji, getProductPhoto, getMerchantCover, normalizeText
  tracking.ts       # extractOrderId, orderFlowIndex, FINAL_TRACKING_STATUSES
```

Criterio: funciones sin JSX y sin estado de React. Si una función usa `window`,
aislarla en `storage.ts` con guardas.

Riesgo: bajo. Se puede hacer con `git mv` + ajuste de imports.

## Fase 3 — `pedir-client.tsx`: componentes de UI (riesgo medio)

Extraer por bloques visuales, pasando props explícitas:

```
src/app/pedir/components/
  Brand.tsx             # TropiGOLogo, TropiGOWordmark
  CatalogHeader.tsx     # búsqueda, categorías, ubicación
  MerchantCard.tsx
  ProductCard.tsx
  ProductSheet.tsx      # variantes/opciones
  CartSheet.tsx         # items, cantidades, subtotal, envío, total
  CheckoutFlow.tsx      # datos, pago, confirmación
  OrdersTab.tsx         # mis pedidos + tracking
  ProfileTab.tsx        # datos de contacto, accesos
  LoyaltyCard.tsx
```

- El estado compartido se queda en `pedir-client.tsx` o se mueve a
  `use-pedir-state.ts`. No crear un store global para una sola pantalla.
- Los componentes no llaman APIs directamente; reciben callbacks.
- Mantener `"use client"` solo donde haga falta.

Riesgo: medio. Hacer un componente por commit y probar el checkout completo.

## Fase 4 — Worker (riesgo alto, hacer con cuidado)

```
src/worker/
  index.ts              # arranque + wiring
  http-server.ts        # /health, /send-message, /qr
  baileys/connection.ts # socket, QR, reconexión, sesión
  baileys/outbound.ts   # resolveOutboundJid + envío
  handlers/inbound.ts   # normalización y buffer
  handlers/menu.ts      # botones, encuestas, menús
  handlers/media.ts     # audio, imagen, QR, comprobantes
  handlers/rides.ts     # ofertas y carreras
  agent.ts              # llamada a runAgentChat + contexto
```

- Extraer primero `http-server.ts` (bajo acoplamiento).
- Luego `outbound.ts` con `resolveOutboundJid` y tests manuales de envío.
- Dejar `index.ts` como composición, no como implementación.
- No cambiar el contrato de `/send-message` ni los headers.

Riesgo: alto. Probar con un número de prueba y revisar `/health` después de
cada deploy.

## Fase 5 — `order-service.ts` (riesgo medio-alto)

```
src/lib/orders/
  types.ts          # OrderToolContext, QuoteItemInput, QuoteSnapshotItem...
  quote.ts          # createOrderQuote, findActiveZoneForQuery
  confirm.ts        # confirmAndCreateOrder
  queries.ts        # getOrderForCustomer
  status.ts         # ORDER_STATUS_TRANSITIONS, transitionOrderStatus
  assignment.ts     # assignRiderToOrder, acceptOrderAsRider
  index.ts          # reexporta la API pública actual
```

- Mantener `index.ts` para no romper imports existentes.
- Mover primero las constantes y tipos; luego las funciones puras; al final las
  que tocan Prisma.
- No cambiar nombres de estados ni payloads.

Riesgo: medio-alto. Probar cotización, confirmación, asignación y cancelación.

## Fase 6 — Paneles y dashboard (opcional)

Aplicar el mismo patrón a:

- `rider-access-client.tsx`: separar pestañas (`Carreras`, `En curso`,
  `Ganancias`, `Perfil`) y el hook de polling.
- `ia-client.tsx`: separar proveedores, modelos, pruebas y prompt.
- `loyalty/service.ts`: separar sellos, premios, QR y consultas.
- `conversaciones-client.tsx`, `zonas-client.tsx`, `ajustes-client.tsx`: extraer
  subcomponentes de formulario.

## Cómo medir el éxito

- Ningún archivo de UI supera ~800 líneas (ideal < 400).
- Ningún servicio de dominio supera ~600 líneas.
- `npx tsc --noEmit` y `npm run build` pasan en cada commit.
- Los flujos críticos siguen funcionando:
  - `/pedir` → pedido → seguimiento.
  - WhatsApp → cotización → confirmación.
  - Rider → aceptar → entregar.
  - Fidelidad → sello → ruleta → premio.
  - Pago → comprobante → verificación.

## Qué no hacer

- No dividir por “capas” artificiales (`helpers/`, `utils/`) sin dominio claro.
- No crear un `index.ts` gigante que reintroduzca el problema.
- No mover código y cambiar lógica en el mismo commit.
- No refactorizar mientras hay un incidente de producción abierto.
- No tocar migraciones ni el design-system en este plan.

## Orden sugerido

1. Fase 2 (tipos/helpers de `/pedir`).
2. Fase 3 (componentes de `/pedir`, uno por uno).
3. Fase 4 (`http-server` y `outbound` del worker).
4. Fase 5 (`order-service`).
5. Fase 6 (paneles y dashboard).

Cada fase debe dejar `main` desplegable. Si algo se complica, se detiene y se
reevalúa; no se fuerza el refactor.
