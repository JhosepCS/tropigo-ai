-- Dos ruletas por tarjeta: una al 7.º servicio y otra al 11.º.
ALTER TABLE "BusinessProfile"
  ADD COLUMN "loyaltyFirstPrizeAt" INTEGER NOT NULL DEFAULT 7;

ALTER TABLE "Customer"
  ADD COLUMN "loyaltyFirstWheelClaimed" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Customer_whatsappLid_idx" ON "Customer"("whatsappLid");

-- La tarjeta pasa de 10 a 11 servicios. La ruleta intermedia se activa en el 7.º.
UPDATE "BusinessProfile"
  SET "loyaltyStampsRequired" = 11
  WHERE "loyaltyStampsRequired" = 10;

UPDATE "BusinessProfile"
  SET "loyaltyRewardDescription" = 'Ruleta de premios TropiGO'
  WHERE "loyaltyRewardDescription" = '10mo pedido gratis';
