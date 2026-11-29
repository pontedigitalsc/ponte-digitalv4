-- ═══════════════════════════════════════════════════════════════════════════
-- P106 — Verificação de acesso pela API pública do Supabase (anon / authenticated)
-- SOMENTE LEITURA: consulta apenas o catálogo do Postgres. Não lê dados de
-- nenhuma tabela e não altera nada. Pode rodar no SQL Editor do Supabase.
--
-- Cada seção mostra um tipo de caminho de acesso. Resultado seguro esperado
-- depois da migration 013: as seções 1, 3, 4, 5 e 6 sem linhas "EXPOSTO"/"ATENÇÃO".
-- Zero linhas numa seção isolada não prova segurança: leia o resumo (seção 7).
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. ACESSO EFETIVO POR TABELA (inclui privilégios herdados e concedidos a PUBLIC)
--    EXPOSTO          = a role tem privilégio e a tabela NÃO tem RLS → acesso permitido
--    VER POLÍTICAS    = tem privilégio, RLS ligado e existe política para a role → revisar
--    NEGADO (RLS)     = tem privilégio, mas RLS ligado sem política → nenhuma linha
--    NEGADO (GRANT)   = sem privilégio nenhum → acesso negado antes do RLS
WITH roles(r) AS (VALUES ('anon'), ('authenticated')),
tabelas AS (
  SELECT c.oid, c.relname, c.relrowsecurity AS rls, c.relforcerowsecurity AS forcado
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relname <> '_prisma_migrations'
)
SELECT t.relname AS tabela, ro.r AS role, t.rls AS rls_habilitado, t.forcado AS rls_forcado,
  (has_table_privilege(ro.r, t.oid, 'SELECT') OR has_table_privilege(ro.r, t.oid, 'INSERT')
   OR has_table_privilege(ro.r, t.oid, 'UPDATE') OR has_table_privilege(ro.r, t.oid, 'DELETE')) AS tem_privilegio,
  CASE
    WHEN NOT (has_table_privilege(ro.r, t.oid, 'SELECT') OR has_table_privilege(ro.r, t.oid, 'INSERT')
              OR has_table_privilege(ro.r, t.oid, 'UPDATE') OR has_table_privilege(ro.r, t.oid, 'DELETE')) THEN 'NEGADO (GRANT)'
    WHEN NOT t.rls THEN 'EXPOSTO'
    WHEN EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = t.relname
                 AND (ro.r = ANY (p.roles) OR 'public' = ANY (p.roles))) THEN 'VER POLÍTICAS'
    ELSE 'NEGADO (RLS)'
  END AS acesso_efetivo
FROM tabelas t CROSS JOIN roles ro
WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ro.r)
ORDER BY acesso_efetivo, tabela, role;

-- 2. POLÍTICAS RLS EXISTENTES (a migration 013 não cria nenhuma; a Ponte não usa a Data API)
SELECT tablename, policyname, roles, cmd, permissive FROM pg_policies WHERE schemaname = 'public' ORDER BY 1, 2;

-- 3. VIEWS E MATERIALIZED VIEWS acessíveis pelas roles da API (views ignoram o RLS do dono)
SELECT c.relname AS objeto, CASE c.relkind WHEN 'v' THEN 'view' ELSE 'materialized view' END AS tipo, r AS role,
  'ATENÇÃO' AS situacao
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace, (VALUES ('anon'), ('authenticated')) AS x(r)
WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')
  AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r)
  AND has_table_privilege(r, c.oid, 'SELECT');

-- 4. FUNÇÕES no schema public executáveis pelas roles da API (chamáveis via /rpc)
SELECT p.proname AS funcao, pg_get_function_identity_arguments(p.oid) AS argumentos,
  p.prosecdef AS security_definer, r AS role,
  CASE WHEN p.prosecdef THEN 'ATENÇÃO (security definer)' ELSE 'revisar' END AS situacao
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace, (VALUES ('anon'), ('authenticated')) AS x(r)
WHERE n.nspname = 'public' AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r)
  AND has_function_privilege(r, p.oid, 'EXECUTE')
ORDER BY 1;

-- 5. SEQUÊNCIAS utilizáveis pelas roles da API
SELECT c.relname AS sequencia, r AS role, 'ATENÇÃO' AS situacao
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace, (VALUES ('anon'), ('authenticated')) AS x(r)
WHERE n.nspname = 'public' AND c.relkind = 'S' AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r)
  AND (has_sequence_privilege(r, c.oid, 'USAGE') OR has_sequence_privilege(r, c.oid, 'SELECT') OR has_sequence_privilege(r, c.oid, 'UPDATE'));

-- 6. PRIVILÉGIOS PADRÃO PARA OBJETOS FUTUROS no schema public
--    Linhas com anon/authenticated = tabelas novas nascerão com acesso para a API.
--    A migration 013 remove os padrões criados pela role que a executa; padrões de
--    outras roles (ex.: supabase_admin) aparecem aqui para decisão.
SELECT pg_get_userbyid(d.defaclrole) AS criado_por,
  CASE d.defaclobjtype WHEN 'r' THEN 'tabelas' WHEN 'S' THEN 'sequências' WHEN 'f' THEN 'funções' ELSE d.defaclobjtype::text END AS objetos,
  a.grantee::regrole::text AS concede_para, a.privilege_type,
  CASE WHEN a.grantee::regrole::text IN ('anon', 'authenticated') THEN 'ATENÇÃO' ELSE 'ok' END AS situacao
FROM pg_default_acl d JOIN pg_namespace n ON n.oid = d.defaclnamespace
CROSS JOIN LATERAL aclexplode(d.defaclacl) a
WHERE n.nspname = 'public'
ORDER BY situacao, criado_por, objetos;

-- 7. RESUMO
WITH t AS (
  SELECT c.oid, c.relrowsecurity rls FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relname <> '_prisma_migrations'
)
SELECT
  (SELECT count(*) FROM t) AS tabelas,
  (SELECT count(*) FROM t WHERE NOT rls) AS tabelas_sem_rls,
  (SELECT count(*) FROM t, (VALUES ('anon'), ('authenticated')) x(r)
     WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) AND NOT t.rls
       AND (has_table_privilege(r, t.oid, 'SELECT') OR has_table_privilege(r, t.oid, 'INSERT')
            OR has_table_privilege(r, t.oid, 'UPDATE') OR has_table_privilege(r, t.oid, 'DELETE'))) AS combinacoes_expostas,
  (SELECT count(*) FROM pg_policies WHERE schemaname = 'public') AS politicas,
  current_user AS role_desta_consulta;
