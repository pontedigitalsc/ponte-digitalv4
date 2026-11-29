-- P106 — trava de CI: falha se alguma tabela do schema public estiver sem RLS
-- ou acessível pelas roles da API pública. Rodar DEPOIS de `prisma migrate deploy`
-- em banco de teste (ver .github/workflows/ci.yml). Sai com erro = pipeline vermelho.
DO $$
DECLARE
  sem_rls text;
  expostas text;
BEGIN
  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO sem_rls
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
    AND c.relname <> '_prisma_migrations' AND NOT c.relrowsecurity;

  IF sem_rls IS NOT NULL THEN
    RAISE EXCEPTION 'P106: tabela(s) sem RLS: %. Toda migration que cria tabela deve incluir ALTER TABLE ... ENABLE ROW LEVEL SECURITY.', sem_rls;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('anon', 'authenticated')) THEN
    SELECT string_agg(DISTINCT c.relname, ', ') INTO expostas
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace,
         (SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')) r
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm')
      AND has_table_privilege(r.rolname, c.oid, 'SELECT');
    IF expostas IS NOT NULL THEN
      RAISE EXCEPTION 'P106: objeto(s) legíveis pela API pública: %', expostas;
    END IF;
  END IF;

  RAISE NOTICE 'P106: verificação de RLS ok';
END $$;
