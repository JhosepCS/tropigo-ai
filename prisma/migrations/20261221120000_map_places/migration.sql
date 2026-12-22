-- Mapa orientativo de Ivirgarzama: directorio de negocios y lugares.
-- Migración aditiva: crea "MapPlace" y carga la base existente (zonas/POIs
-- con coordenadas y comercios con ubicación). No modifica tablas existentes.

CREATE TABLE "MapPlace" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'TIENDA',
    "description" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "logoUrl" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "hoursJson" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL DEFAULT 'RIDER',
    "createdByRiderId" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MapPlace_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MapPlace_isActive_category_idx" ON "MapPlace"("isActive", "category");
CREATE INDEX "MapPlace_latitude_longitude_idx" ON "MapPlace"("latitude", "longitude");
CREATE INDEX "MapPlace_name_idx" ON "MapPlace"("name");

-- Misma postura de seguridad que el resto de tablas: RLS activo y sin
-- privilegios para los roles públicos de Supabase ni PUBLIC.
ALTER TABLE "MapPlace" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "MapPlace" FROM anon, authenticated, PUBLIC;

-- 1) Base orientativa: puntos de las zonas actuales (lat/lng dentro de
--    polygonGeoJson). Se toleran filas con JSON inválido sin abortar.
DO $$
DECLARE
  z record;
  j jsonb;
  lat double precision;
  lng double precision;
  cat text;
BEGIN
  FOR z IN
    SELECT "id", "name", "description", "polygonGeoJson", "createdAt", "updatedAt"
    FROM "DeliveryZone"
    WHERE "polygonGeoJson" IS NOT NULL
  LOOP
    BEGIN
      j := z."polygonGeoJson"::jsonb;
    EXCEPTION WHEN others THEN
      CONTINUE;
    END;

    BEGIN
      lat := (j->>'latitude')::double precision;
      lng := (j->>'longitude')::double precision;
    EXCEPTION WHEN others THEN
      CONTINUE;
    END;

    IF lat IS NULL OR lng IS NULL THEN
      CONTINUE;
    END IF;

    cat := upper(trim(coalesce(nullif(j->>'category', ''), 'GENERAL')));
    IF cat NOT IN ('TIENDA', 'RESTAURANTE', 'MERCADO', 'HOSPITAL', 'HOTEL', 'EDUCACION', 'TERMINAL', 'RESIDENCIAL', 'CALLE') THEN
      cat := 'GENERAL';
    END IF;

    INSERT INTO "MapPlace" (
      "id", "name", "category", "description", "address", "latitude", "longitude",
      "isActive", "isVerified", "source", "createdAt", "updatedAt"
    )
    VALUES (
      z."id",
      z."name",
      cat,
      NULLIF(trim(z."description"), ''),
      NULLIF(trim(j->>'streets'), ''),
      lat,
      lng,
      true,
      false,
      'BASE',
      z."createdAt",
      z."updatedAt"
    )
    ON CONFLICT ("id") DO NOTHING;
  END LOOP;
END $$;

-- 2) Comercios con ubicación registrada: se incorporan con logo, teléfono y
--    horarios si ya los tienen. Su id queda enlazado como "merchant_<id>".
DO $$
DECLARE
  m record;
  cat text;
  label text;
  hrs text;
BEGIN
  FOR m IN
    SELECT * FROM "Merchant"
    WHERE "latitude" IS NOT NULL AND "longitude" IS NOT NULL
  LOOP
    label := lower(coalesce(m."category", '') || ' ' || coalesce(m."name", ''));

    IF label ~ '(farmac|salud|clínic|clinic|médic|medic)' THEN
      cat := 'HOSPITAL';
    ELSIF label ~ '(restaur|poller|comida|pizzer|café|cafe|panader|confiter|bar )' THEN
      cat := 'RESTAURANTE';
    ELSIF label ~ '(mercado|abarrot|súper|super|minimarket)' THEN
      cat := 'MERCADO';
    ELSIF label ~ '(hotel|aloj|hospedaj|residencial|hostal)' THEN
      cat := 'HOTEL';
    ELSIF label ~ '(colegio|escuela|instituto|universi|educa)' THEN
      cat := 'EDUCACION';
    ELSE
      cat := 'TIENDA';
    END IF;

    SELECT jsonb_agg(
      jsonb_build_object(
        'd', s."dayOfWeek",
        'o', s."openTime",
        'c', s."closeTime",
        'x', s."isClosed"
      )
      ORDER BY s."dayOfWeek"
    )::text
    INTO hrs
    FROM "MerchantSchedule" s
    WHERE s."merchantId" = m."id";

    INSERT INTO "MapPlace" (
      "id", "name", "category", "description", "address", "phone", "logoUrl",
      "latitude", "longitude", "hoursJson", "isActive", "isVerified", "source",
      "createdAt", "updatedAt"
    )
    VALUES (
      'merchant_' || m."id",
      m."name",
      cat,
      NULLIF(trim(coalesce(m."description", '')), ''),
      NULLIF(trim(coalesce(m."address", '')), ''),
      NULLIF(trim(coalesce(m."phone", '')), ''),
      coalesce(
        NULLIF(trim(coalesce(m."logoUrl", '')), ''),
        NULLIF(trim(coalesce(m."imageUrl", '')), '')
      ),
      m."latitude",
      m."longitude",
      hrs,
      true,
      true,
      'MERCHANT',
      now(),
      now()
    )
    ON CONFLICT ("id") DO NOTHING;
  END LOOP;
END $$;
