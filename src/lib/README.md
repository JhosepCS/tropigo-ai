# src/lib — lógica de negocio

Todo lo que no es UI ni una ruta API vive aquí. Las rutas deben delegar en estos
módulos; si una regla se repite, este es el lugar para centralizarla.

| Módulo | Responsabilidad | Archivos clave |
|---|---|---|
| `access/` | Tokens de acceso rápido de riders y comercios. | `tokens.ts` |
| `accounts/` | Verificación de WhatsApp y códigos. | `verification.ts` |
| `ai/` | Agente, herramientas, prompts, modelos y formato. | `agent.ts`, `tools/index.ts`, `config-manager.ts`, `model-defaults.ts` |
| `auth/` | Sesión admin, RBAC y auth de clientes. | `session.ts`, `rbac.ts`, `customer-auth.ts`, `secret.ts` |
| `calendar/` | Google Calendar opcional. | `google-calendar.ts` |
| `catalog/` | Tarjeta PNG del catálogo. | `card.ts` |
| `conversations/` | Handoff IA ↔ humano. | `handoff-service.ts` |
| `crawler/` | Scraping auxiliar. | `scraper.ts` |
| `dashboard/` | Navegación del CRM. | `sections.ts` |
| `geo/` | Zonas, distancias, GPS y geocodificación. | `delivery-center.ts`, `distance.ts`, `location-processor.ts`, `maps-distance.ts` |
| `loyalty/` | Sellos, ruletas, premios, QR y canje. | `service.ts`, `prizes.ts`, `code.ts`, `prompt.ts` |
| `memory/` | Memoria y resúmenes por cliente. | `customer-memory.ts`, `conversation-summary.ts` |
| `orders/` | Cotización, confirmación y estados. | `order-service.ts`, `confirmation.ts` |
| `payments/` | Métodos, QR del rider y comprobantes. | `service.ts`, `receipt-service.ts`, `types.ts` |
| `promotions/` | Promociones activas. | `active-promos.ts` |
| `rides/` | Tarifas y vehículos. | `fare.ts`, `access.ts`, `vehicle.ts` |
| `schedule/` | Horarios de atención. | `operating-hours.ts` |
| `settlements/` | Liquidaciones y conciliación. | `service.ts` |
| `tracking/` | Datos del mapa de seguimiento. | `service.ts` |
| `whatsapp/` | Adaptadores, notificaciones y media. | `notifications.ts`, `baileys-adapter.ts`, `meta-cloud-adapter.ts`, `worker-url.ts` |

## Reglas

- **Sin JSX.** Si necesitas UI, va en `src/components` o `src/app`.
- **Sin `window`/`localStorage`** salvo utilidades explícitas de cliente.
- **Prisma solo aquí** (y en `src/worker` por la sesión de WhatsApp). Las rutas
  no deberían tener consultas complejas.
- **Errores de dominio:** usa clases/mensajes claros; no filtres detalles
  internos al cliente.
- **Fechas:** la UI muestra hora de Bolivia (`America/La_Paz`); el servidor
  guarda UTC.
- **Montos:** `Float` en Bs.; redondea solo al mostrar. El servidor recalcula
  siempre el total.

## Dónde agregar

| Necesitas… | Va en… |
|---|---|
| Nueva regla de pedidos | `orders/` |
| Nuevo premio o cambio de ruleta | `loyalty/` |
| Nuevo método de pago | `payments/` |
| Nueva herramienta de IA | `ai/tools/` + registro en `ai/tools/index.ts` |
| Nueva notificación | `whatsapp/notifications.ts` |
| Nuevo cálculo de distancia | `geo/` |
| Nuevo estado de carrera | `rides/` + schema + UI + notificaciones |

Antes de cambiar una regla, lee `docs/reglas-negocio.md`.
