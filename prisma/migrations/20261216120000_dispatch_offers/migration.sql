-- Despacho automático: ofertas de carrera con expiración y cola de excepciones.
-- Solo agrega columnas y una tabla nueva; no modifica datos existentes.

ALTER TABLE "Order" ADD COLUMN "dispatchVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN "dispatchEscalatedAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN "dispatchException" TEXT;

CREATE TABLE "OrderOffer" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "riderId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderOffer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrderOffer_orderId_riderId_key" ON "OrderOffer"("orderId", "riderId");
CREATE INDEX "OrderOffer_orderId_status_idx" ON "OrderOffer"("orderId", "status");
CREATE INDEX "OrderOffer_riderId_status_expiresAt_idx" ON "OrderOffer"("riderId", "status", "expiresAt");
CREATE INDEX "Order_status_dispatchEscalatedAt_idx" ON "Order"("status", "dispatchEscalatedAt");

ALTER TABLE "OrderOffer" ADD CONSTRAINT "OrderOffer_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrderOffer" ADD CONSTRAINT "OrderOffer_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "Rider"("id") ON DELETE CASCADE ON UPDATE CASCADE;
