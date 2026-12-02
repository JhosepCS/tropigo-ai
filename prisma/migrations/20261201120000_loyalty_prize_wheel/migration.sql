-- Ruleta de premios de fidelidad: reclamos con código único, estado y
-- vencimiento. Migración aditiva: no elimina columnas ni datos existentes.

CREATE TABLE "LoyaltyPrizeClaim" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "prizeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "claimCode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "orderId" TEXT,
    "rideId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "redeemedAt" TIMESTAMP(3),

    CONSTRAINT "LoyaltyPrizeClaim_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LoyaltyPrizeClaim_claimCode_key" ON "LoyaltyPrizeClaim"("claimCode");
CREATE INDEX "LoyaltyPrizeClaim_customerId_status_idx" ON "LoyaltyPrizeClaim"("customerId", "status");
CREATE INDEX "LoyaltyPrizeClaim_expiresAt_idx" ON "LoyaltyPrizeClaim"("expiresAt");

ALTER TABLE "LoyaltyPrizeClaim"
  ADD CONSTRAINT "LoyaltyPrizeClaim_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- La carrera guarda el descuento del premio y si se usó un premio.
ALTER TABLE "RideTrip"
  ADD COLUMN IF NOT EXISTS "discountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  ADD COLUMN IF NOT EXISTS "loyaltyPrizeApplied" BOOLEAN NOT NULL DEFAULT false;

-- El premio fijo "10mo pedido gratis" pasa a ser la ruleta de premios.
ALTER TABLE "BusinessProfile"
  ALTER COLUMN "loyaltyRewardDescription" SET DEFAULT 'Ruleta de premios TropiGO';

UPDATE "BusinessProfile"
  SET "loyaltyRewardDescription" = 'Ruleta de premios TropiGO'
  WHERE "loyaltyRewardDescription" = '10mo pedido gratis';
