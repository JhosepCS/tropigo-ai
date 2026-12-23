# Reglas de negocio

Este documento resume las invariantes que **no** se deben romper al tocar
pedidos, fidelidad, tarifas, pagos o liquidaciones. El código manda; si algo
cambia, actualiza este archivo en el mismo commit.

## Pedidos

### Estados y transiciones

```
PROGRAMADO ──► RECIBIDO ──► EN_PREPARACION ──► LISTO_RECOJO ──► ASIGNADO ──► EN_CAMINO ──► ENTREGADO
    │              │              │                  │              │             │
    └──────────────┴──────────────┴──────────────────┴──────────────┴─────────────┴──► CANCELADO
```

| Estado | Siguiente permitido |
|---|---|
| `PROGRAMADO` | `RECIBIDO` (activación automática del tick ~20 min antes), `CANCELADO` |
| `RECIBIDO` | `EN_PREPARACION`, `CANCELADO` |
| `EN_PREPARACION` | `LISTO_RECOJO`, `CANCELADO` |
| `LISTO_RECOJO` | `ASIGNADO`, `CANCELADO` |
| `ASIGNADO` | `EN_CAMINO`, `CANCELADO` |
| `EN_CAMINO` | `ENTREGADO`, `CANCELADO` |
| `ENTREGADO` | — |
| `CANCELADO` | — |

La tabla vive en `ORDER_STATUS_TRANSITIONS`
(`src/lib/orders/order-service.ts`). No inventes estados nuevos sin migración,
UI, notificaciones y métricas.

### Creación y precios

- El pedido se crea con `createOrderQuote` + `confirmAndCreateOrder`.
- **El servidor recalcula todo:** subtotal, envío, descuentos, premio y total.
  Los montos del cliente son solo una referencia.
- `Order.clientRequestId` es único. Un reintento con el mismo ID devuelve el
  mismo pedido; no dupliques.
- `source`: `APP`, `WHATSAPP`, `CRM` o `WEB`. La app usa `APP`.
- `orderType`: `DELIVERY`, `MANDADO_EXPRESS` o `TAKEAWAY`.
- El pedido real solo se confirma con una confirmación explícita del cliente
  (`isSafeExplicitConfirmation`). La cotización por sí sola no crea el pedido.

### Programación, regalos, PIN y propina

- **Programación:** `scheduledFor` se valida en el servidor
  (`src/lib/scheduling/bolivia.ts`): `datetime-local` sin zona se interpreta
  como `America/La_Paz` (UTC-4); anticipación mínima 20 minutos, máximo 14
  días. Con `scheduledFor`, el pedido nace `PROGRAMADO` y no se notifica al
  comercio hasta que `runDispatchTick` lo pasa a `RECIBIDO` cuando faltan
  ≤20 minutos (CAS + historial + aviso a cliente y comercio).
- **Regalo:** solo cuenta `CUSTOMER` con sesión (`session.customerId`). Exige
  nombre y WhatsApp válido del destinatario; genera `recipientToken` y
  `shareToken` opacos. El enlace `/regalo/[token]` confirma o rechaza; un
  rechazo no cancela el pedido. Los enlaces `/compartir/[token]` son de solo
  lectura y nunca devuelven teléfonos del rider ni PIN.
- **PIN de entrega:** si el cliente lo pide (por defecto sí), `Order.deliveryPin`
  se genera con `crypto.randomInt` y se valida en tiempo constante. El rider
  debe enviarlo al marcar `ENTREGADO` (panel por token y ruta legada con
  sesión); el staff del CRM puede marcar entregado sin PIN para resolver
  excepciones. El PIN solo se devuelve al cliente dueño del pedido
  (`/api/app/orders`); tracking público, enlaces compartidos y panel del rider
  solo ven el booleano.
- **PIN de abordaje:** toda carrera creada por la app genera `boardingPin`;
  el conductor lo pide al pasajero antes de `EN_CURSO`, con rate limit (8
  intentos/10 min). Las carreras programadas se ofrecen desde 30 minutos antes
  y no se pueden iniciar si faltan más de 20 minutos.
- **Propina:** `tipAmount` es informativa en efectivo (0–50 Bs, redondeo 0.5).
  Se guarda en el pedido/carrera y se muestra al comercio/rider, pero **nunca**
  se suma al total cotizado ni se cobra en línea.
- **Paradas intermedias:** hasta 2 en `RideTrip.stopsJson` (texto informativo
  para el conductor; no recalculan la tarifa).

### Asignación de rider

- Al pasar a `LISTO_RECOJO`, si `BusinessProfile.autoAssignRiders` está activo,
  se crea una **oferta con vencimiento de 90 s** al rider activo y disponible
  con menos entregas. El pedido no se asigna hasta que el rider la acepta.
- Si la oferta vence, el tick la pasa al siguiente rider. Tras 3 intentos el
  pedido entra a la cola de excepciones (`SIN_ACEPTACION`).
- Si no hay rider disponible, el pedido queda para asignación manual y, tras
  5 minutos, se marca `SIN_RIDER`.
- La asignación manual sigue disponible y expira las ofertas pendientes.
- Al aceptar la oferta se avisa al cliente.

### Cancelación

- Cancelar un pedido devuelve el premio de fidelidad a `PENDIENTE`
  (`restoreLoyaltyOnCancellation`) para que el cliente no lo pierda.
- No se puede apagar a un rider con carreras `ASIGNADO` o `EN_CAMINO`.

## Delivery y tarifas

- El delivery se cobra por **zona** más un **recargo por distancia** desde la
  Plaza Principal de Ivirgarzama.
- Por defecto: 2 km incluidos y 2 Bs/km adicional. Es configurable.
- Si el cliente comparte GPS (normal o en tiempo real), se estima ruta, ETA y
  recargo con `src/lib/geo/`.
- La última ubicación del cliente se guarda en
  `Customer.savedLatitude/savedLongitude` y `lastLocationLabel`; la IA la
  reutiliza para no volver a pedirla.
- Si no hay coordenadas del comercio, el seguimiento traza la ruta punteada
  desde el vehículo hasta el destino.
- Los comercios sin productos disponibles no pueden cotizar; se sugiere
  Mercado TropiGO.

## Fidelidad

### Tarjeta y sellos

- Una tarjeta por cliente, código público `TGO-XXXXXXXX`.
- Un sello por pedido `ENTREGADO`.
- Un sello por carrera `FINALIZADO` **solo** si
  `BusinessProfile.loyaltyCountRides` está activo.
- `Customer.loyaltyStamps` guarda los sellos actuales.
- `stampsNeeded = loyaltyStampsRequired` (11 por defecto).
- `firstStampsNeeded = loyaltyFirstPrizeAt` (7 por defecto).
- Si `loyaltyDoubleStampsUntil` está vigente, cada evento suma 2 sellos, con
  tope en `stampsNeeded`.

### Dos ruletas

| Ruleta | Se habilita | ¿Reinicia sellos? | Flag |
|---|---|---|---|
| Primera | Sello 7 (`loyaltyFirstPrizeAt`) | **No** | `Customer.loyaltyFirstWheelClaimed` |
| Final | Sello 11 (`loyaltyStampsRequired`) | **Sí**, vuelve a 0 y rehabilita la primera | — |

- El cliente gira en `/fidelidad/TGO-XXXXXXXX` con
  `spinLoyaltyPrize(code, tier)`, `tier = FIRST | FULL`.
- El giro es idempotente por nivel: no se puede girar dos veces la misma ruleta
  en la misma tarjeta.
- Cada giro crea un `LoyaltyPrizeClaim` con código `TGO-P-XXXXXX`, estado
  `PENDIENTE` y vencimiento a 30 días.
- Catálogos de premios: `FIRST` (premios pequeños) y `FULL` (catálogo completo)
  en `src/lib/loyalty/prizes.ts`.

### Consumo y restauración de premios

- Pedido: el premio se aplica al cotizar (`getLoyaltyDiscountForQuote`) y se
  consume al confirmar (`consumeOrderPrizeClaim`).
- Carrera: se consume al solicitar la mototaxi (`consumeRidePrizeClaim`) y se
  refleja en `RideTrip.discountAmount`.
- Si el pedido se cancela, el premio vuelve a `PENDIENTE`.
- El CRM puede asignar manualmente el premio de la primera ruleta (`FIRST`,
  conserva sellos) o de la final (`FULL`, reinicia).

### Niveles

| Nivel | Servicios |
|---|---|
| Bronce | 0–9 |
| Plata | 10–29 |
| Oro | 30+ |

- El nombre en la tarjeta pública y en la consulta por código va enmascarado.
- El QR enviado por WhatsApp abre la tarjeta digital; `getAppUrl()` descarta
  `localhost` en producción.

## Mototaxi

- Tarifa mínima absoluta: **10 Bs.** Configurable desde **Ajustes**.
- Vehículos: `MOTO` y `TORITO_TRIMOVIL`; el torito puede tener recargo.
- Estados: `SOLICITADO → CONDUCTOR_ASIGNADO → EN_CURSO → FINALIZADO` o
  `CANCELADO`.
- Las ofertas `SOLICITADO` solo se muestran a riders libres con vehículo
  compatible.
- La primera aceptación gana con un CAS en la base; no implementes una segunda
  ruta de aceptación sin CAS.
- `RideTrip.fareAmount` es el monto final; `discountAmount` refleja el premio.
- `paymentMethod`: `EFECTIVO` o `QR_BANCO`.
- `paymentStatus`: `PENDIENTE` o `PAGADO_VERIFICADO`.
- Al finalizar se sella la tarjeta si corresponde y se avisa al cliente.

## Seguridad del cliente

- `/seguridad` (app cliente) exige sesión `CUSTOMER` con `session.customerId` y
  muestra servicios activos, botón SOS/incidente y hasta 3 contactos de
  confianza (`TrustedContact`).
- Las alertas (`SafetyAlert`) se ligan siempre a un pedido o carrera **del
  propio cliente** y en estado activo; un duplicado en 3 minutos devuelve la
  alerta existente. Rate limit: 8 alertas/5 min por cliente.
- El CRM (`/dashboard/seguridad`) lista alertas y permite pasar a
  `EN_ATENCION` o `RESUELTA` con nota (`PATCH /api/crm/safety/alerts/[id]`,
  solo `SUPERADMIN`/`ADMIN`/`OPERATOR`).
- Los enlaces públicos por token (`/compartir/[token]`, `/regalo/[token]`) son
  de solo lectura o respuesta acotada, tienen rate limit y nunca exponen
  teléfonos del rider, PIN ni medios de pago.
- Migración `20261222120000_yango_logistics_safety`: `TrustedContact` y
  `SafetyAlert` tienen RLS activo y `REVOKE ALL` para `anon`, `authenticated`
  y `PUBLIC`, como el resto de tablas.

## Pagos

### Métodos

- Se configuran en **Ajustes → Pagos** (`src/lib/payments/`).
- Tipos: `CASH`, `QR`, `WALLET`, `BANK`.
- Ejemplos: efectivo, QR Simple, Tigo Money, Altoke, Yape, ZAS y transferencia.
- El QR personal del rider (`Rider.paymentQrJson`) se muestra en `/pagar/[id]`
  cuando el pedido tiene rider asignado.

### Comprobantes

- El cliente reporta el pago con una foto.
- Gemini Vision extrae monto, billetera, referencia y titular.
- La verificación automática solo procede si **monto y titular/cuenta
  coinciden**. Si no, queda `PENDIENTE` para revisión manual.
- `PaymentRecord.verificationStatus`: `PENDIENTE`, `PAGADO_VERIFICADO`,
  `RECHAZADO`.
- `PaymentRecord.provider`: `QR_SIMPLE`, `EFECTIVO`, `TIGO_MONEY`, `MANUAL`.
- No marques un pago como verificado sin comprobante o aprobación humana.

### Liquidaciones

- `/dashboard/liquidaciones` audita entregas y carreras en tiempo real.
- Cruza efectivo vs digital (QR Simple/transferencias).
- Concilia subtotales de comida con restaurantes.
- Calcula balances netos (a rendir o a cobrar) y registra `RiderSettlement`.
- El resumen se puede enviar formateado por WhatsApp.

## Notificaciones WhatsApp

| Evento | Destinatario |
|---|---|
| Pedido confirmado | Comercio |
| Rider asignado | Rider y cliente |
| Cambio de estado del pedido | Cliente |
| Carrera aceptada, iniciada o finalizada | Cliente |
| Código de verificación | Cliente, comercio o rider |
| Enlace de acceso | Rider o comercio |
| Premio/ruleta disponible | Cliente (contexto de la IA) |

- Usa `src/lib/whatsapp/notifications.ts` y los adaptadores existentes.
- No llames a Baileys directamente desde una ruta de UI.
- Resuelve el LID antes de enviar en frío (ver
  `operaciones/whatsapp.md`).

## Cuentas y privacidad

- Teléfonos en E.164 (`+591XXXXXXXX`).
- La verificación guarda solo el hash del código, no el código.
- Cambiar el WhatsApp de una cuenta reinicia su verificación.
- Un comercio queda `PENDIENTE` al registrarse; verificar su WhatsApp lo pasa a
  `EN_REVISION` y generar su enlace de cocina lo marca `VERIFICADO`.
- Un rider tiene dos dimensiones separadas: aprobación (`PENDIENTE_APROBACION` /
  `ACTIVO`) y verificación de WhatsApp (`phoneVerifiedAt`).
- Los tokens de acceso son credenciales: no se loguean ni se comparten.

## Catálogo

- `/pedir` solo lista comercios abiertos con al menos un producto disponible.
- “Insumos”, “abarrotes”, “limpieza”, “frescos” o “compra de mercado” se
  interpretan como **Mercado TropiGO**.
- La app no muestra categorías de licores.
- Las fotos de producto se sirven por `/api/public/product-image/[id]`; si no
  hay foto, el worker genera una tarjeta PNG del catálogo.
- Los productos del Mercado se cargan de forma idempotente con
  `scripts/seed-market-products.ts`.

## Al cambiar una regla

1. Identifica el servicio en `src/lib/`.
2. Actualiza el código y, si hay migración, crea una **nueva** carpeta aditiva.
3. Ajusta las notificaciones y la UI afectadas.
4. Actualiza este documento y `docs/estado-actual.md` si cambia el alcance.
5. Verifica con `npx tsc --noEmit` y `npm run build`.
6. Prueba el flujo real: cotizar → confirmar → estado → notificación.
