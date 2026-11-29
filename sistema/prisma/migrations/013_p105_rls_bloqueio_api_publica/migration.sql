-- 013 — P105: bloqueio da API pública do Supabase (Data API / PostgREST)
--
-- PROBLEMA (achado P105): a aplicação acessa o banco SÓ pelo Prisma (conexão
-- direta, role dona das tabelas). Mas o Supabase também expõe o schema
-- `public` pela Data API, usando a chave anônima — que fica visível no
-- navegador. Sem RLS, quem tem essa chave pode ler/escrever as tabelas.
-- O arquivo antigo `prisma/rls-policies.sql` nunca funcionou: referencia
-- colunas `empresa_id`/`supabase_id` (as reais são "empresaId"/"supabaseId"),
-- falha na função auxiliar e cobre só 31 das 62 tabelas.
--
-- DECISÃO: a Ponte não usa a Data API. Então a política correta e mais simples
-- é NEGAR TUDO para as roles da API (`anon`, `authenticated`):
--   1. habilitar RLS em todas as tabelas do schema public (sem policies =
--      nenhuma linha visível para quem não é dono / não tem BYPASSRLS);
--   2. revogar os privilégios dessas roles nas tabelas e sequências.
-- O Prisma não é afetado: o dono da tabela ignora RLS (sem FORCE).
--
-- TRAVA DE SEGURANÇA: se a role que executa esta migration NÃO for dona das
-- tabelas e não tiver BYPASSRLS, a migration ABORTA antes de alterar algo —
-- habilitar RLS nesse cenário bloquearia o próprio app.
--
-- IMPORTANTE: requer autorização para rodar em produção (P105 §20).
-- Antes, confirme que DATABASE_URL (app) usa a MESMA role de DIRECT_URL.
-- Toda tabela NOVA criada depois desta migration deve incluir
-- `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` (ver scripts/verificar-rls.sql).

DO $$
DECLARE
  t record;
  pode_ignorar_rls boolean;
BEGIN
  SELECT rolbypassrls OR rolsuper INTO pode_ignorar_rls FROM pg_roles WHERE rolname = current_user;

  FOR t IN
    SELECT tablename, tableowner FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  LOOP
    IF t.tableowner <> current_user AND NOT pode_ignorar_rls THEN
      RAISE EXCEPTION 'P105: abortado — a role % não é dona de "%" (dono: %) e não tem BYPASSRLS. Habilitar RLS bloquearia o app.',
        current_user, t.tablename, t.tableowner;
    END IF;
  END LOOP;

  FOR t IN
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;

  -- P106: além dos objetos atuais, remove os PRIVILÉGIOS PADRÃO que o Supabase
  -- configura para objetos criados por esta role — sem isso, toda tabela criada
  -- depois desta migration nasceria acessível para anon/authenticated.
  -- (Padrões definidos por OUTRAS roles, ex. supabase_admin, não podem ser
  -- alterados daqui; scripts/verificar-rls.sql seção 6 os lista.)
  -- Funções nascem executáveis por PUBLIC (todas as roles, inclusive anon);
  -- revogar só de anon/authenticated não basta. Hoje o schema não tem funções,
  -- mas uma futura (ex.: SECURITY DEFINER) ficaria chamável via /rpc.
  EXECUTE 'REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC';
  -- O padrão "PUBLIC executa funções" é GLOBAL: um REVOKE com IN SCHEMA não o
  -- anula (regra do Postgres). Vale para funções futuras criadas por esta role.
  EXECUTE 'ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC';

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon';
    EXECUTE 'REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated';
    EXECUTE 'REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM authenticated';
  END IF;
END $$;
