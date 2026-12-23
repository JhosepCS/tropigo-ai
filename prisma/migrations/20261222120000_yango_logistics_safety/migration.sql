-- Migración aditiva: pedidos programados y regalos, PIN de entrega/abordaje,
-- propina, enlaces para compartir, paradas intermedias, contactos de confianza
-- y alertas de seguridad (SOS). No modifica ni elimina columnas existentes.

-- 1) Order: programación, regalo, PIN de entrega, enlace y propina.
ALTER TABLE "Order"
  ADD COLUMN "scheduledFor" TIMESTAMP(3),
  ADD COLUMN "isGift" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "giftMessage" TEXT,
  ADD COLUMN "recipientName" TEXT,
  ADD COLUMN "recipientPhone" TEXT,
  ADD COLUMN "recipientToken" TEXT,
  ADD COLUMN "recipientConfirmedAt" TIMESTAMP(3),
  ADD COLUMN "recipientDeclinedAt" TIMESTAMP(3),
  ADD COLUMN "recipientDeclineReason" TEXT,
  ADD COLUMN "deliveryPin" TEXT,
  ADD COLUMN "shareToken" TEXT,
  ADD COLUMN "tipAmount" DOUBLE PRECISION NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "Order_recipientToken_key" ON "Order"("recipientToken");
CREATE UNIQUE INDEX "Order_shareToken_key" ON "Order"("shareToken");
CREATE INDEX "Order_status_scheduledFor_idx" ON "Order"("status", "scheduledFor");

-- 2) RideTrip: programación, PIN de abordaje, enlace, propina y paradas.
ALTER TABLE "RideTrip"
  ADD COLUMN "scheduledFor" TIMESTAMP(3),
  ADD COLUMN "boardingPin" TEXT,
  ADD COLUMN "sharedToken" TEXT,
  ADD COLUMN "tipAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "stopsJson" TEXT;

CREATE UNIQUE INDEX "RideTrip_sharedToken_key" ON "RideTrip"("sharedToken");
CREATE INDEX "RideTrip_status_scheduledFor_idx" ON "RideTrip"("status", "scheduledFor");

-- 3) Contactos de confianza del cliente.
CREATE TABLE "TrustedContact" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrustedContact_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TrustedContact_customerId_phone_key" ON "TrustedContact"("customerId", "phone");
CREATE INDEX "TrustedContact_customerId_idx" ON "TrustedContact"("customerId");

ALTER TABLE "TrustedContact"
  ADD CONSTRAINT "TrustedContact_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- 4) Alertas de seguridad (SOS / incidentes) para pedidos y viajes activos.
CREATE TABLE "SafetyAlert" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "orderId" TEXT,
    "rideTripId" TEXT,
    "category" TEXT NOT NULL DEFAULT 'SOS',
    "message" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "status" TEXT NOT NULL DEFAULT 'ABIERTA',
    "attendedByUserId" TEXT,
    "attendedAt" TIMESTAMP(3),
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SafetyAlert_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SafetyAlert_status_createdAt_idx" ON "SafetyAlert"("status", "createdAt");
CREATE INDEX "SafetyAlert_customerId_createdAt_idx" ON "SafetyAlert"("customerId", "createdAt");
CREATE INDEX "SafetyAlert_orderId_idx" ON "SafetyAlert"("orderId");
CREATE INDEX "SafetyAlert_rideTripId_idx" ON "SafetyAlert"("rideTripId");

ALTER TABLE "SafetyAlert"
  ADD CONSTRAINT "SafetyAlert_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SafetyAlert"
  ADD CONSTRAINT "SafetyAlert_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SafetyAlert"
  ADD CONSTRAINT "SafetyAlert_rideTripId_fkey"
  FOREIGN KEY ("rideTripId") REFERENCES "RideTrip"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SafetyAlert"
  ADD CONSTRAINT "SafetyAlert_attendedByUserId_fkey"
  FOREIGN KEY ("attendedByUserId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- 5) Misma postura de seguridad que el resto de tablas: RLS activo y sin
--    privilegios para los roles públicos de Supabase ni PUBLIC.
ALTER TABLE "TrustedContact" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "TrustedContact" FROM anon, authenticated, PUBLIC;

ALTER TABLE "SafetyAlert" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "SafetyAlert" FROM anon, authenticated, PUBLIC;
