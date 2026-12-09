-- Verificación de cuentas (cliente, comercio y repartidor).
-- Solo agrega columnas y una tabla nueva; no modifica datos existentes.

ALTER TABLE "Customer" ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3);

ALTER TABLE "Merchant" ADD COLUMN "ownerName" TEXT;
ALTER TABLE "Merchant" ADD COLUMN "ownerCi" TEXT;
ALTER TABLE "Merchant" ADD COLUMN "verificationStatus" TEXT NOT NULL DEFAULT 'PENDIENTE';
ALTER TABLE "Merchant" ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3);
ALTER TABLE "Merchant" ADD COLUMN "verifiedAt" TIMESTAMP(3);

ALTER TABLE "Rider" ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3);
ALTER TABLE "Rider" ADD COLUMN "ciNumber" TEXT;
ALTER TABLE "Rider" ADD COLUMN "licenseNumber" TEXT;

CREATE TABLE "PhoneVerification" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'CUSTOMER',
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhoneVerification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PhoneVerification_phone_purpose_createdAt_idx" ON "PhoneVerification"("phone", "purpose", "createdAt");
