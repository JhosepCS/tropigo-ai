# Despacho automático de pedidos

> Relacionado: [`whatsapp.md`](whatsapp.md), [`despliegue.md`](despliegue.md) y
> [`../reglas-negocio.md`](../reglas-negocio.md).

El despacho automático ofrece cada pedido `LISTO_RECOJO` a un repartidor libre
con una **oferta que vence a los 90 segundos**. Si nadie la acepta, pasa al
siguiente. Si se agotan los intentos, el pedido entra a la cola de excepciones.

Esto evita el problema del modelo con etiquetas de WhatsApp: dos personas no
pueden tomar el mismo pedido, y queda registro de quién lo tomó y cuándo.

## Flujo

```
Pedido pasa a LISTO_RECOJO
        │
        ▼
Se crea OrderOffer (PENDING, vence en 90 s)
        │
        ├── El rider acepta → pedido ASIGNADO (CAS atómico)
        │
        └── Vence → tick la marca EXPIRED y ofrece al siguiente
                │
                └── 3 intentos sin aceptación → cola de excepciones
```

Reglas:

- El pedido **no** se asigna hasta que el rider acepta. Mientras tanto sigue en
  `LISTO_RECOJO` y con `assignedRiderId = null`.
- Un rider no puede tener dos ofertas vigentes a la vez.
- Un rider recibe como máximo **una oferta por pedido** (`@@unique`).
- La asignación manual desde el CRM sigue funcionando y expira las ofertas
  pendientes.
- Si el pedido se cancela, las ofertas pendientes se expiran.

## Piezas

| Archivo | Qué hace |
|---|---|
| `prisma/schema.prisma` | Modelo `OrderOffer` y campos `dispatch*` en `Order`. |
| `src/lib/orders/dispatch.ts` | Crear ofertas y ejecutar el tick. |
| `src/lib/orders/order-service.ts` | Aceptación atómica y transiciones. |
| `src/app/api/repartidor/acceso/[token]/orders/route.ts` | Devuelve ofertas vigentes al panel del rider. |
| `src/app/api/cron/tick/route.ts` | Endpoint protegido que ejecuta el tick. |

## Activación

### 1. Aplicar la migración

```bash
npx prisma migrate deploy
npx prisma generate
```

La migración `20261216120000_dispatch_offers` es aditiva: solo agrega columnas y
la tabla `OrderOffer`.

### 2. Configurar el secreto

Opción recomendada, en Vercel (y en local si quieres probar):

```
CRON_SECRET=<cadena-larga-y-aleatoria>
```

Si `CRON_SECRET` no está configurado, el endpoint también acepta un token
derivado de `ENCRYPTION_KEY` con HMAC-SHA256 y contexto
`tropigo:cron-tick:v1`. La clave maestra nunca se envía: solo se usa para
calcular y comparar el token. Sin ninguno de los dos secretos, en producción el
endpoint responde `401`.

En desarrollo local, sin secretos, se permite para facilitar las pruebas.

### 3. Programar el tick cada minuto

El plan gratuito de Vercel no permite cron cada minuto, así que se usa
`pg_cron` + `pg_net` de Supabase (incluidos en el plan gratuito).

En el SQL Editor de Supabase:

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'tropigo-dispatch',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://tropigo-ai.vercel.app/api/cron/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer TU_CRON_SECRET'
    ),
    body := '{}'::jsonb
  );
  $$
);
```

Verificar que quedó programado:

```sql
select jobid, jobname, schedule, active from cron.job;
```

> En la instalación actual el job se llama `tropigo-dispatch`, corre cada minuto
> y usa el token derivado de `ENCRYPTION_KEY`. El comando del job queda guardado
> en Supabase (`cron.job`), no en este repositorio.

Ver las últimas ejecuciones:

```sql
select status, return_message, start_time
from cron.job_run_details
order by start_time desc
limit 10;
```

Para pausarlo:

```sql
select cron.unschedule('tropigo-dispatch');
```

### 4. Probar a mano

```bash
curl -X POST https://tropigo-ai.vercel.app/api/cron/tick \
  -H "Authorization: Bearer $CRON_SECRET"
```

Respuesta esperada:

```json
{
  "ok": true,
  "at": "2026-12-16T12:00:00.000Z",
  "expiredOffers": 0,
  "offered": 1,
  "noRiders": 0,
  "escalated": 0,
  "merchantEscalated": 0
}
```

## Cola de excepciones

La forma más rápida de revisarlos es abrir **`/dashboard/excepciones`** en el
CRM (también aparece en el menú como **Excepciones**). La pantalla se actualiza
cada 15 segundos y muestra el tiempo de espera, el comercio con su teléfono y el
total del pedido.

Los pedidos que necesitan atención humana quedan marcados en `Order`:

| `dispatchException` | Significado |
|---|---|
| `SIN_RIDER` | No hay repartidores libres y pasaron 5 minutos. |
| `SIN_ACEPTACION` | Se ofreció a 3 riders y ninguno aceptó. |
| `COMERCIO_NO_CONFIRMA` | El comercio no aceptó el pedido en 10 minutos. |

Consulta rápida:

```sql
select "orderNumber", status, "dispatchException", "dispatchEscalatedAt"
from "Order"
where "dispatchEscalatedAt" is not null
  and status not in ('ENTREGADO', 'CANCELADO')
order by "dispatchEscalatedAt" asc;
```

La marca se limpia automáticamente cuando el pedido avanza o se cancela.

## Prueba manual del flujo completo

1. Crea un pedido de prueba y ponlo en `LISTO_RECOJO` desde el CRM.
2. Verifica que se creó una oferta:

```sql
select o."orderNumber", o.status, o."assignedRiderId",
       f.status as offer_status, f."expiresAt", r.name as rider
from "Order" o
join "OrderOffer" f on f."orderId" = o.id
join "Rider" r on r.id = f."riderId"
order by f."createdAt" desc
limit 5;
```

3. Abre el panel del rider con su enlace: debe ver la tarjeta con el aviso
   **“Oferta con tiempo limitado”** y el botón **“Aceptar oferta”**.
4. Acepta. El pedido debe pasar a `ASIGNADO`, el rider a `isAvailable = false`
   y las demás ofertas a `EXPIRED`.
5. Deja vencer otra oferta sin aceptar y ejecuta el tick: debe pasar al
   siguiente rider.

## Rollback

- Desactivar el cron: `select cron.unschedule('tropigo-dispatch');`
- El código puede volver atrás sin borrar datos: `OrderOffer` y las columnas
  `dispatch*` son inertes si nadie las usa.
- No ejecutes `prisma migrate reset` sobre datos reales.
