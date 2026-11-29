-- P105 — verificação de RLS e privilégios da API pública do Supabase.
-- Rodar no SQL Editor do Supabase (somente leitura, não altera nada).
-- Resultado esperado depois da migration 013: as duas consultas retornam ZERO linhas.

-- 1. Tabelas do schema public SEM RLS habilitado
SELECT c.relname AS tabela_sem_rls
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
  AND c.relname <> '_prisma_migrations'
  AND NOT c.relrowsecurity
ORDER BY 1;

-- 2. Privilégios que as roles da API pública ainda têm nas tabelas
SELECT grantee, table_name, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated')
ORDER BY 1, 2, 3;
