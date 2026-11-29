#!/usr/bin/env node
// P106-D — Reconciliação de cadastros entre o Supabase Auth e o banco da Ponte.
// SOMENTE LEITURA: lista divergências; não apaga, não altera, não envia e-mail.
//
// Uso (com as variáveis do ambiente que se quer auditar):
//   node scripts/reconciliar-cadastros.mjs [diasPendente=7]
// Precisa de NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e DATABASE_URL.
// Saída: apenas IDs e datas (nenhum e-mail ou nome é impresso).
import pg from 'pg'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const chave = process.env.SUPABASE_SERVICE_ROLE_KEY
const banco = process.env.DATABASE_URL
const diasPendente = Number.parseInt(process.argv[2] ?? '7', 10) || 7
if (!url || !chave || !banco) {
  console.error('BLOQUEIO: defina NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e DATABASE_URL.')
  process.exit(2)
}

async function usuariosDoAuth() {
  const todos = []
  for (let pagina = 1; pagina < 1000; pagina++) {
    const res = await fetch(`${url}/auth/v1/admin/users?page=${pagina}&per_page=1000`, {
      headers: { apikey: chave, Authorization: `Bearer ${chave}` },
    })
    if (!res.ok) throw new Error(`Auth respondeu ${res.status}`)
    const lote = (await res.json()).users ?? []
    todos.push(...lote)
    if (lote.length < 1000) break
  }
  return todos
}

const cliente = new pg.Client({ connectionString: banco })
await cliente.connect()
try {
  const auth = await usuariosDoAuth()
  const { rows } = await cliente.query(
    `select u.id, u."supabaseId", u."criadoEm", u.ativo, u."deletedAt" is not null as excluido
       from usuarios u`,
  )
  const noAuth = new Map(auth.map((u) => [u.id, u]))
  const noBanco = new Set(rows.map((r) => r.supabaseId))
  const limite = Date.now() - diasPendente * 86_400_000

  const orfaosBanco = rows.filter((r) => !noAuth.has(r.supabaseId) && !r.excluido)
  const orfaosAuth = auth.filter((u) => !noBanco.has(u.id))
  const pendentes = auth.filter((u) => !u.email_confirmed_at && new Date(u.created_at).getTime() < limite)

  const linha = (t, lista, f) => {
    console.log(`\n${t}: ${lista.length}`)
    for (const item of lista.slice(0, 50)) console.log('  ' + f(item))
    if (lista.length > 50) console.log(`  … e mais ${lista.length - 50}`)
  }
  console.log(`Auth: ${auth.length} usuários | Banco: ${rows.length} usuários`)
  linha('1) No banco sem conta no Auth (login impossível)', orfaosBanco, (r) => `usuario=${r.id} supabaseId=${r.supabaseId} criado=${r.criadoEm.toISOString().slice(0, 10)}`)
  linha('2) No Auth sem usuário no banco (cadastro incompleto ou compensação falhou)', orfaosAuth, (u) => `supabaseId=${u.id} criado=${String(u.created_at).slice(0, 10)} confirmado=${u.email_confirmed_at ? 'sim' : 'não'}`)
  linha(`3) E-mail não confirmado há mais de ${diasPendente} dias`, pendentes, (u) => `supabaseId=${u.id} criado=${String(u.created_at).slice(0, 10)} tem_usuario_no_banco=${noBanco.has(u.id) ? 'sim' : 'não'}`)
  console.log('\nNenhuma alteração foi feita. Exclusões só com aprovação explícita (P106 §21).')
  process.exitCode = orfaosBanco.length || orfaosAuth.length ? 1 : 0
} finally {
  await cliente.end()
}
