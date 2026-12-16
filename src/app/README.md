# src/app — rutas y UI

Next.js App Router. Las páginas son Server Components por defecto; la
interactividad vive en archivos `*-client.tsx`.

## Mapa de rutas

| Ruta | Tipo | Propósito |
|---|---|---|
| `/` | Pública | Portada y entrada a la app. |
| `/pedir` | Cliente | Catálogo, carrito y checkout. |
| `/seguimiento/[id]` | Pública | Tracking de pedido o carrera. |
| `/pagar/[id]` | Pública | Pago con QR/billetera y reporte de comprobante. |
| `/fidelidad/[code]` | Pública | Tarjeta de sellos y ruletas. |
| `/trabajadores` | Pública | Portal de acceso para riders y comercios. |
| `/repartidor/acceso/[token]` | Token | Panel del rider. |
| `/comercio/acceso/[token]` | Token | Panel de cocina del comercio. |
| `/comercio/perfil` | Token | Perfil del comercio. |
| `/registro/repartidor` | Pública | Registro de rider. |
| `/registro/comercio` | Pública | Registro de comercio. |
| `/login`, `/forgot-password`, `/reset-password` | Pública | Autenticación admin. |
| `/dashboard/*` | Admin | CRM: pedidos, clientes, comercios, catálogo, zonas, riders, IA, ajustes, liquidaciones. |
| `/demo`, `/demo-chat-iframe` | Pública | Demo del chat web. |
| `/design-system` | Referencia | Sistema visual congelado. **No modificar sin pedido.** |
| `/api/*` | API | Endpoints REST. |

## Grupos de API

| Grupo | Aprox. | Uso |
|---|---:|---|
| `api/admin/` | 21 | CRM: riders, comercios, pedidos, liquidaciones, configuración. |
| `api/public/` | 23 | Tracking, pagos, registro, fidelidad, imágenes, verificación. |
| `api/auth/` | 8 | Login, logout, sesión, reset. |
| `api/channels/` | 10 | WhatsApp, QR, estado del worker, SSE. |
| `api/repartidor/` | 9 | Acciones del rider por token, ubicación, perfil. |
| `api/comercio/` | 5 | Acciones del comercio por token. |
| `api/conversations/` | 6 | CRM de conversaciones. |
| `api/settings/` | 6 | Ajustes del negocio. |
| `api/integrations/` | 4 | Google, webhooks y otras. |
| `api/orders/` | 3 | Cotización y pedidos del CRM. |
| `api/loyalty/` | 3 | Tarjetas y premios. |
| `api/rides/` | 2 | Carreras. |
| `api/zones/` | 2 | Zonas de delivery. |
| `api/app/` | 1 | `POST /api/app/orders` (app cliente). |
| `api/webchat/` | 1 | Chat web. |

## Convenciones

- **Server Component** para cargar datos con Prisma; **Client Component** solo
  para estado, eventos o APIs del navegador.
- Las páginas no contienen reglas de negocio: llaman a `src/lib`.
- Las rutas API validan, autentican y delegan. Respuestas:
  - éxito: `{ ok: true, ... }` o el objeto de dominio;
  - error: `{ error: "mensaje" }` con el status correcto.
- Autenticación:
  - admin: sesión + RBAC;
  - cliente: `src/lib/auth/customer-auth.ts`;
  - rider/comercio: token del enlace;
  - worker: `x-worker-secret`.
- No expongas tokens en logs, HTML ni analíticas.
- `export const dynamic = "force-dynamic"` solo donde haga falta (datos en vivo).
- Estados obligatorios en UI: cargando, vacío, error y éxito.
- Reutiliza `src/components/ui` y el sistema visual de `docs/ux.md`.
- No agregues rutas sueltas en la raíz de `app/`; usa el grupo que corresponda.

## Dónde agregar

| Necesitas… | Va en… |
|---|---|
| Una pantalla nueva del cliente | `app/<ruta>/page.tsx` + `*-client.tsx` |
| Una pantalla del CRM | `app/dashboard/<sección>/` |
| Una API pública | `app/api/public/<recurso>/route.ts` |
| Una API del CRM | `app/api/admin/<recurso>/route.ts` |
| Una acción por token | `app/api/repartidor|comercio/acceso/[token]/...` |
| Un componente compartido | `src/components/<área>/` |

## Archivos grandes

`pedir/pedir-client.tsx` (~5.000 líneas) y
`repartidor/acceso/[token]/rider-access-client.tsx` (~2.100) están en el plan de
refactor: `docs/planes/refactor-modular.md`. No los dividas sin seguir ese plan.
