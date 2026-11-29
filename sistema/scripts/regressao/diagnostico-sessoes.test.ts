// P107-A — rotas públicas do diagnóstico: uma sessão não lê, responde, finaliza
// nem reivindica a conversa de outra. Banco LOCAL/descartável e dados sintéticos.
// Precisa: BASE_URL, DATABASE_URL, COOKIE_EMPRESA_A, COOKIE_EMPRESA_B,
// SUPABASE_ID_A, SUPABASE_ID_B (usuários sintéticos de empresas diferentes).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import pg from 'pg'

const BASE = process.env.BASE_URL ?? 'http://localhost:3100'
const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
let empresaA = ''
let tokenA = ''

const pedir = (caminho: string, metodo: string, cookie: string, corpo?: unknown) =>
  fetch(`${BASE}${caminho}`, {
    method: metodo,
    redirect: 'manual',
    headers: { Cookie: cookie, 'Content-Type': 'application/json', 'x-forwarded-for': `10.50.${Math.floor(Math.random() * 250)}.1` },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })

before(async () => {
  await db.connect()
  const r = await db.query('select "empresaId" from usuarios where "supabaseId"=$1', [process.env.SUPABASE_ID_A])
  empresaA = r.rows[0].empresaId
  // conversa sintética em andamento, já vinculada à empresa A
  tokenA = randomUUID()
  await db.query(
    `insert into conversas (id, token, fluxo, respostas, concluida, "empresaId", "criadaEm", "atualizadaEm")
     values ($1, $2, 'primeira-conversa', '{}', false, $3, now(), now())`,
    [randomUUID(), tokenA, empresaA]
  )
})

after(async () => {
  await db.query('delete from conversas where token=$1', [tokenA])
  await db.end()
})

const ROTAS: [string, string, unknown?][] = [
  ['/api/conversa', 'GET'],
  ['/api/conversa', 'POST', { resposta: 'x' }],
  ['/api/conversa/finalizar', 'POST'],
  ['/api/conversa/clareza', 'POST', { categoria: 'x', texto: 'x' }],
  ['/api/conversa/retorno', 'POST', { mudou: 'sim', texto: 'x' }],
]

test('sessão anônima com o token de conversa de empresa: 401 em todas as rotas', async () => {
  for (const [rota, metodo, corpo] of ROTAS) {
    const r = await pedir(rota, metodo, `conv_token=${tokenA}`, corpo)
    assert.equal(r.status, 401, `${metodo} ${rota} devolveu ${r.status}`)
  }
})

test('empresa B logada com o token da conversa de A: 403 em todas as rotas', async () => {
  for (const [rota, metodo, corpo] of ROTAS) {
    const r = await pedir(rota, metodo, `${process.env.COOKIE_EMPRESA_B}; conv_token=${tokenA}`, corpo)
    assert.equal(r.status, 403, `${metodo} ${rota} devolveu ${r.status}`)
  }
})

test('empresa A logada continua usando a própria conversa', async () => {
  const r = await pedir('/api/conversa', 'GET', `${process.env.COOKIE_EMPRESA_A}; conv_token=${tokenA}`)
  assert.equal(r.status, 200)
})

test('token inventado não alcança conversa alheia: nasce conversa nova', async () => {
  const inventado = randomUUID()
  const r = await pedir('/api/conversa', 'GET', `conv_token=${inventado}`)
  assert.equal(r.status, 200)
  const corpo = await r.json()
  assert.equal(corpo.concluida, false)
  assert.deepEqual(corpo.respostas, {})
  await db.query('delete from conversas where token=$1', [inventado])
})

test('cadastro com o token da conversa de A não a transfere para a empresa nova', async () => {
  await pedir('/api/auth/criar-conta', 'POST', `conv_token=${tokenA}`, {
    nome: 'Invasor Sintetico', email: `invasor-${Date.now()}@teste.com`, senha: 'SenhaForte123!', nomeEmpresa: 'Empresa Invasora',
  })
  const r = await db.query('select "empresaId" from conversas where token=$1', [tokenA])
  assert.equal(r.rows[0].empresaId, empresaA)
})
