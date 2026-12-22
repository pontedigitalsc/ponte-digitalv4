// P108 — pente fino das rotas públicas do diagnóstico (servidor LOCAL, dados sintéticos).
// Precisa: BASE_URL, DATABASE_URL.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import pg from 'pg'

const BASE = process.env.BASE_URL ?? 'http://localhost:3100'
const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
const tokens: string[] = []
let ipSeq = 0
const ip = () => `10.120.${Math.floor(++ipSeq / 200)}.${ipSeq % 200}`

async function req(caminho: string, metodo: string, token: string | null, corpo?: unknown, bruto?: string, ipFixo?: string) {
  return fetch(`${BASE}${caminho}`, {
    method: metodo,
    headers: { ...(token ? { Cookie: `conv_token=${token}` } : {}), 'Content-Type': 'application/json', 'x-forwarded-for': ipFixo ?? ip() },
    body: bruto ?? (corpo ? JSON.stringify(corpo) : undefined),
  })
}

async function novaConversa() {
  const token = randomUUID()
  tokens.push(token)
  const r = await req('/api/conversa', 'GET', token)
  return { token, corpo: await r.json() }
}

before(async () => { await db.connect() })

after(async () => {
  await db.query('delete from conversas where token = any($1)', [tokens])
  await db.query("delete from solicitacoes_founder where \"nomeEmpresa\" like 'P108 Sintetica%'")
  await db.end()
})

test('o token do diagnóstico fica só no cookie httpOnly (não volta no JSON)', async () => {
  const { corpo } = await novaConversa()
  assert.equal(corpo.token, undefined)
  assert.ok(corpo.perguntaAtual?.id)
})

test('só a pergunta pendente é aceita; chave injetada e opção inválida são recusadas', async () => {
  const { token, corpo } = await novaConversa()
  const p = corpo.perguntaAtual
  const valida = p.opcoes[0].valor
  assert.equal((await req('/api/conversa', 'POST', token, { perguntaId: '__proto__', valor: 'x' })).status, 422)
  assert.equal((await req('/api/conversa', 'POST', token, { perguntaId: 'frente.proximo', valor: 'lucro' })).status, 422) // pular
  assert.equal((await req('/api/conversa', 'POST', token, { perguntaId: p.id, valor: '<script>alert(1)</script>' })).status, 422)
  assert.equal((await req('/api/conversa', 'POST', token, { perguntaId: p.id, valor: valida })).status, 200)
  assert.equal((await req('/api/conversa', 'POST', token, { perguntaId: p.id, valor: valida })).status, 422) // já respondida
})

test('não finaliza com perguntas pendentes', async () => {
  const { token } = await novaConversa()
  assert.equal((await req('/api/conversa/finalizar', 'POST', token)).status, 422)
})

test('JSON malformado não derruba as rotas (nada de 500)', async () => {
  const { token } = await novaConversa()
  for (const rota of ['/api/conversa', '/api/conversa/clareza', '/api/conversa/retorno', '/api/founder/solicitar']) {
    const r = await req(rota, 'POST', token, undefined, '{quebrado')
    assert.ok(r.status >= 400 && r.status < 500, `${rota} devolveu ${r.status}`)
  }
})

test('GET sem cookie é limitado (não cria conversas sem fim)', async () => {
  const fixo = `10.121.${Math.floor(Math.random() * 250)}.7`
  const status: number[] = []
  for (let i = 0; i < 33; i++) status.push((await req('/api/conversa', 'GET', null, undefined, undefined, fixo)).status)
  assert.ok(status.includes(429), `sem 429 em 33 chamadas: ${[...new Set(status)]}`)
})

test('formulário Founder enviado duas vezes vira um pedido só', async () => {
  const dados = {
    nomeEmpresa: `P108 Sintetica ${randomUUID().slice(0, 6)}`, responsavel: 'Pessoa Sintetica', segmento: 'servicos', cidadeRegiao: 'Florianopolis',
    oQueEmpresaFaz: 'Teste sintetico de envio duplicado', principalDesafio: 'Teste sintetico de envio', gostariaEnxergar: 'Teste sintetico de envio', motivacao: 'Teste sintetico de envio',
  }
  const [a, b] = await Promise.all([req('/api/founder/solicitar', 'POST', null, dados), req('/api/founder/solicitar', 'POST', null, dados)])
  assert.equal(a.status, 200)
  assert.equal(b.status, 200)
  const n = (await db.query('select count(*)::int n from solicitacoes_founder where "nomeEmpresa"=$1', [dados.nomeEmpresa])).rows[0].n
  assert.equal(n, 1, `pedidos gravados: ${n}`)
})
