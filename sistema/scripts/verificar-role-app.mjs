/**
 * P106 — confere a role que a APLICAÇÃO usa no banco (DATABASE_URL) e a role
 * das migrations (DIRECT_URL). SOMENTE LEITURA (consulta o catálogo).
 *
 * Por que: a migration 013 habilita RLS sem políticas. Isso é transparente para
 * quem é DONO das tabelas (ou tem BYPASSRLS), mas bloquearia uma role que não
 * seja dona. A trava da migration confere só a role que a EXECUTA (DIRECT_URL);
 * este script confere também a role do app (DATABASE_URL).
 *
 * Uso (na pasta sistema, com o .env do ambiente a verificar):
 *   node scripts/verificar-role-app.mjs
 * Seguro para rodar em produção: não lê dados nem altera nada.
 */
import 'dotenv/config'
import pg from 'pg'

const SQL = `
  SELECT current_user AS role,
         r.rolsuper AS superuser, r.rolbypassrls AS bypassrls,
         (SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations') AS tabelas,
         (SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
            AND tableowner <> current_user) AS tabelas_de_outro_dono,
         (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relforcerowsecurity) AS tabelas_com_force_rls,
         (SELECT string_agg(DISTINCT tableowner, ', ') FROM pg_tables WHERE schemaname = 'public') AS donos
  FROM pg_roles r WHERE r.rolname = current_user`

async function verificar(nome, url) {
  if (!url) return console.log(`${nome}: não definida`)
  const client = new pg.Client({ connectionString: url })
  try {
    await client.connect()
    const { rows: [r] } = await client.query(SQL)
    const ignoraRls = r.superuser || r.bypassrls || Number(r.tabelas_de_outro_dono) === 0
    const forcado = Number(r.tabelas_com_force_rls) > 0
    console.log(`\n${nome}`)
    console.log(`  role: ${r.role} | superuser: ${r.superuser} | bypassrls: ${r.bypassrls}`)
    console.log(`  tabelas: ${r.tabelas} | de outro dono: ${r.tabelas_de_outro_dono} | com FORCE RLS: ${r.tabelas_com_force_rls} | donos: ${r.donos}`)
    console.log(ignoraRls && !forcado
      ? '  RESULTADO: OK — esta role não é afetada por RLS sem políticas.'
      : '  RESULTADO: BLOQUEIO — habilitar RLS sem políticas afetaria esta role. NÃO aplicar a 013 sem resolver.')
    return ignoraRls && !forcado
  } catch (e) {
    console.log(`${nome}: erro de conexão (${e.message})`)
    return false
  } finally {
    await client.end().catch(() => {})
  }
}

const app = await verificar('DATABASE_URL (aplicação)', process.env.DATABASE_URL)
const mig = await verificar('DIRECT_URL (migrations)', process.env.DIRECT_URL)
process.exitCode = app && mig ? 0 : 1
