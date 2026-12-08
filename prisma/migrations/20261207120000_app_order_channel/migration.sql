-- Canal de origen del pedido e idempotencia para la app móvil.
-- Un pedido creado desde la app envía clientRequestId; si la red falla y el
-- cliente reintenta, la API devuelve el mismo pedido en vez de duplicarlo.
ALTER TABLE "Order" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'WHATSAPP';
ALTER TABLE "Order" ADD COLUMN "clientRequestId" TEXT;

CREATE UNIQUE INDEX "Order_clientRequestId_key" ON "Order"("clientRequestId");
