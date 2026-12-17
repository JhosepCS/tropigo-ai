-- Endurecimiento de RLS y permisos de la Data API.
--
-- Contexto: todas las tablas ya tienen RLS activado y hoy no existen políticas,
-- por lo que PostgREST devuelve 0 filas a `anon`. Aun así, los grants seguían
-- abiertos y una política futura mal escrita podría exponer datos. La app usa
-- Prisma desde el servidor (rol postgres/service_role), así que la Data API no
-- necesita acceso directo a ninguna tabla de `public`.

-- 1. Asegurar RLS en todas las tablas existentes (idempotente).
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.relname);
  END LOOP;
END
$$;

-- 2. Quitar acceso directo de los roles públicos de Supabase y de PUBLIC.
--    (Las funciones de Postgres dan EXECUTE a PUBLIC por defecto, así que
--    revocar solo a anon/authenticated no alcanza.)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated, PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated, PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated, PUBLIC;

-- 3. No volver a otorgar acceso automático a tablas/objetos nuevos.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- 4. El token de verificación de Meta no debe ser un valor conocido del repo.
--    Si quedó el valor por defecto, se reemplaza por uno aleatorio.
UPDATE "WhatsAppConfig"
SET "metaWebhookVerifyToken" = encode(gen_random_bytes(24), 'hex')
WHERE "metaWebhookVerifyToken" = 'tropigo_verify_token_2025';
