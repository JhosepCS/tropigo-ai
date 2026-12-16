# Arquitectura

TropiGO es un monolito Next.js con lógica de dominio en `src/lib` y un worker
Baileys separado. No hay microservicios: el worker es el único proceso extra y
existe porque WhatsApp necesita una conexión persistente.

## Vista de pájaro

```
┌──────────────────────────────┐        ┌──────────────────────────┐
│  Cliente (APK / navegador)   │        │  WhatsApp del cliente    │
│  /pedir, /seguimiento,       │        │  (o chat web)            │
│  /fidelidad, /pagar          │        └────────────┬─────────────┘
└──────────────┬───────────────┘                     │
               │ HTTPS                               │ Baileys / Meta
               ▼                                     ▼
┌─────────────────────────────────────────────────────────────────────┐
│  Next.js en Vercel                                                  │
│  src/app (UI + API routes)  →  src/lib (dominio)  →  Prisma        │
│  IA: src/lib/ai (agente + herramientas)                             │
└──────────────────────────────┬──────────────────────────────────────┘
                               │
                               ▼
                    ┌──────────────────────┐
                    │ Supabase PostgreSQL  │
                    └──────────────────────┘

┌──────────────────────────────┐
│ Worker Baileys en Render     │  src/worker/index.ts
│ socket WhatsApp + IA + HTTP  │  /health, /send-message, /qr
└──────────────────────────────┘
```

## Capas

| Capa | Ubicación | Responsabilidad |
|---|---|---|
| Presentación | `src/app/**/page.tsx`, `*-client.tsx`, `src/components/` | UI, estado de pantalla, llamadas a APIs. |
| API | `src/app/api/**/route.ts` | Autenticación, validación, orquestación y respuesta HTTP. |
| Dominio | `src/lib/<dominio>/` | Reglas de negocio, cálculos, Prisma, integraciones. |
| Persistencia | `prisma/schema.prisma` + `prisma/migrations/` | Modelo y evolución de datos. |
| Mensajería | `src/lib/whatsapp/` + `src/worker/` | Adaptadores Meta/Baileys, envío, recepción y sesión. |
| IA | `src/lib/ai/` | Orquestador, herramientas, prompts, modelos y formato. |

Regla práctica: si una regla se repite en dos rutas API o en una ruta y el
worker, muévela a `src/lib`. Las rutas no deben contener reglas de negocio.

## Carpetas de `src/lib`

| Módulo | Qué resuelve |
|---|---|
| `access/` | Tokens de acceso rápido para riders y comercios. |
| `accounts/` | Verificación de WhatsApp con códigos de 6 dígitos. |
| `ai/` | Agente, herramientas, configuración, modelos y respuesta. |
| `auth/` | Sesión de admin, RBAC y autenticación de clientes. |
| `calendar/` | Agendamiento opcional en Google Calendar. |
| `catalog/` | Tarjeta PNG del catálogo para WhatsApp. |
| `conversations/` | Handoff IA ↔ humano y reanudación. |
| `crawler/` | Scraping auxiliar de catálogos. |
| `dashboard/` | Navegación y secciones del CRM. |
| `geo/` | Zonas, distancias, GPS y geocodificación inversa. |
| `loyalty/` | Sellos, ruletas, premios, QR y canje. |
| `memory/` | Memoria estructurada y resúmenes por cliente. |
| `orders/` | Cotización, confirmación y transiciones de pedidos. |
| `payments/` | Métodos, QR del rider y comprobantes. |
| `promotions/` | Promociones activas por día/hora. |
| `rides/` | Tarifas, vehículos y datos de carreras. |
| `schedule/` | Horarios de atención. |
| `settlements/` | Cierre de caja y liquidaciones. |
| `tracking/` | Datos del mapa de seguimiento. |
| `whatsapp/` | Adaptadores, notificaciones y descarga de media. |

## Flujos principales

### 1. Pedido desde la app (`/pedir`)

1. El cliente arma el carrito en `src/app/pedir/pedir-client.tsx`.
2. `POST /api/app/orders` valida el payload y llama a `createOrderQuote` y
   `confirmAndCreateOrder` (`src/lib/orders/order-service.ts`).
3. El servidor **recalcula** precios, envío, descuentos y total. El monto del
   cliente nunca se usa como verdad.
4. `Order.clientRequestId` es único: un reintento de red devuelve el mismo
   pedido en vez de duplicarlo.
5. Se guardan `Order`, `OrderQuote`, `OrderItem`, `OrderStatusHistory` y se
   disparan notificaciones (`src/lib/whatsapp/notifications.ts`).
6. Si el servidor falla o el carrito mezcla comercios, `/pedir` cae al respaldo
   por WhatsApp.

### 2. Pedido por WhatsApp

1. **Baileys:** el worker recibe el mensaje, lo agrupa ~2.5 s y llama a
   `runAgentChat` (`src/lib/ai/agent.ts`) en el mismo proceso.
2. **Meta Cloud API:** el webhook `src/app/api/channels/whatsapp/webhook/route.ts`
   normaliza texto, audio, imagen, QR y ubicación, y llama al mismo orquestador.
3. El agente elige herramientas de `src/lib/ai/tools/index.ts` (catálogo,
   cotizar, fidelidad, pagos, ubicación, memoria, handoff).
4. La cotización se crea con `createOrderQuote`; el pedido real solo se confirma
   con una confirmación explícita del cliente (`isSafeExplicitConfirmation`).
5. La respuesta se envía por el adaptador correspondiente y se guarda como
   `Message` para que el CRM la muestre.

### 3. Mototaxi

1. El cliente solicita una carrera; se crea `RideTrip` en `SOLICITADO` con
   origen, destino, distancia y tarifa (`src/lib/rides/fare.ts`).
2. El panel del rider (`/repartidor/acceso/[token]`) muestra las ofertas si el
   rider está libre y su vehículo coincide.
3. La primera aceptación gana con un CAS en la base
   (`/api/repartidor/acceso/[token]/ride-action`).
4. Estados: `SOLICITADO → CONDUCTOR_ASIGNADO → EN_CURSO → FINALIZADO` (o
   `CANCELADO`). Cada cambio avisa al cliente.
5. Al finalizar se sella la tarjeta si `loyaltyCountRides` está activo.

### 4. Fidelidad

1. Pedido `ENTREGADO` → `awardLoyaltyOnDelivery`; carrera `FINALIZADO` →
   `awardLoyaltyOnRideCompletionById`.
2. Cada evento suma un sello (o dos si hay sellos dobles vigentes).
3. La primera ruleta se habilita en el sello 7 y **no** reinicia sellos. La
   final se habilita en el sello 11 y **sí** reinicia la tarjeta.
4. El cliente gira en `/fidelidad/TGO-XXXXXXXX`; se crea un
   `LoyaltyPrizeClaim` `PENDIENTE` con vencimiento a 30 días.
5. El premio se aplica al cotizar y se consume al confirmar el pedido o la
   carrera. Si se cancela, vuelve a `PENDIENTE`.

### 5. Pagos

1. Los métodos se configuran en **Ajustes → Pagos** (`src/lib/payments/`).
2. El cliente paga en `/pagar/[id]` y reporta el pago con una foto.
3. Gemini Vision extrae monto, billetera, referencia y titular
   (`src/lib/payments/receipt-service.ts`).
4. Se verifica automáticamente solo si monto y titular/cuenta coinciden; si no,
   queda `PENDIENTE` para revisión manual.
5. `PaymentRecord.verificationStatus`: `PENDIENTE`, `PAGADO_VERIFICADO` o
   `RECHAZADO`.

### 6. Seguimiento y GPS

1. El rider comparte ubicación desde su panel. En la APK, el servicio en primer
   plano sigue enviando con la pantalla apagada.
2. `POST /api/repartidor/acceso/[token]/location` actualiza
   `Rider.currentLatitude/currentLongitude/lastLocationAt`.
3. La ubicación del cliente se guarda en `Customer.savedLatitude/savedLongitude`
   y `lastLocationLabel`.
4. `src/lib/tracking/service.ts` arma los datos y
   `src/components/map/ivirgarzama-map.tsx` dibuja el mapa, la ruta y la moto.

## Modelo de datos (agrupado)

| Grupo | Modelos principales |
|---|---|
| Identidad | `User`, `Profile`, `Session`, `PasswordResetToken` |
| Clientes | `Customer`, `UserAddress`, `PhoneVerification`, `CustomerMemoryFact`, `ConversationSummary` |
| Catálogo | `City`, `DeliveryZone`, `CommercialCategory`, `Merchant`, `MerchantBranch`, `MerchantSchedule`, `ProductCategory`, `Product`, `ProductImage`, `ProductVariant`, `ProductOptionGroup`, `ProductOptionItem`, `Service` |
| Pedidos | `Order`, `OrderQuote`, `OrderCounter`, `OrderItem`, `OrderStatusHistory`, `OrderDiscount`, `OrderRating` |
| Mototaxi | `Rider`, `RideTrip`, `RideStatusHistory` |
| Mensajería | `Conversation`, `Message`, `Channel`, `WhatsAppConfig`, `WorkerCommand`, `HandoffHistory` |
| IA | `AssistantConfig`, `KnowledgeBase`, `KnowledgeDocument`, `Faq` |
| Pagos | `PaymentRecord`, `RiderSettlement` |
| Fidelidad | `LoyaltyEvent`, `LoyaltyPrizeClaim` |
| Operación | `BusinessProfile`, `AgencyProfile`, `Promotion`, `ActivityLog`, `Integration`, `Appointment` |

El schema completo está en `prisma/schema.prisma`. No renombres tablas ni
columnas por estética: hay datos reales y código desplegado.

## Autenticación y autorización

| Actor | Mecanismo | Dónde |
|---|---|---|
| Admin/operador | Cookie de sesión JWT + RBAC | `src/lib/auth/session.ts`, `rbac.ts` |
| Cliente de la app | Token de cliente / sesión web | `src/lib/auth/customer-auth.ts` |
| Rider | Token del enlace `/repartidor/acceso/[token]` | `src/lib/access/tokens.ts` |
| Comercio | Token del enlace `/comercio/acceso/[token]` | `src/lib/access/tokens.ts` |
| Worker → web | Header `x-worker-secret` | `src/lib/whatsapp/` y `src/worker/index.ts` |
| Web → worker | Header `x-worker-secret` | `POST /send-message` |

Los tokens de acceso son credenciales: no los loguees ni los expongas en
analíticas. Las APIs por token solo devuelven datos del rider/comercio dueño.

## Convenciones para agregar código

1. **Nueva regla de negocio:** crea o extiende un servicio en `src/lib/<dominio>/`.
2. **Nueva API:** `src/app/api/<área>/<recurso>/route.ts`; valida, autentica y
   delega. No escribas Prisma complejo ahí.
3. **Nueva pantalla:** `src/app/<ruta>/page.tsx` (server) +
   `*-client.tsx` (interacción). Reutiliza `src/components/ui`.
4. **Nuevo modelo:** migración aditiva en
   `prisma/migrations/YYYYMMDDHHMMSS_nombre/migration.sql` + `schema.prisma`.
5. **Nueva herramienta de IA:** `src/lib/ai/tools/<nombre>-tool.ts` y regístrala
   en `src/lib/ai/tools/index.ts`.
6. **Nueva notificación:** `src/lib/whatsapp/notifications.ts`; usa la cola o el
   adaptador existente, no llames a Baileys desde la UI.

## Deuda técnica conocida

Los archivos más grandes concentran demasiada responsabilidad y encarecen la
lectura por parte de humanos e IA:

| Archivo | Líneas aprox. |
|---|---|
| `src/app/pedir/pedir-client.tsx` | 5.000 |
| `src/worker/index.ts` | 3.000 |
| `src/app/repartidor/acceso/[token]/rider-access-client.tsx` | 2.100 |
| `src/lib/orders/order-service.ts` | 1.800 |

No los dividas “de paso”: sigue el plan seguro de
[`planes/refactor-modular.md`](planes/refactor-modular.md).
