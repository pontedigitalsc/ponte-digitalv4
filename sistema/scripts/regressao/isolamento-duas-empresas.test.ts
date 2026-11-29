/**
 * Regressão P106 — isolamento entre DUAS empresas sintéticas, pelas APIs reais.
 *
 * A Empresa B cria registros pelas próprias APIs; a Empresa A tenta ler,
 * editar e excluir esses registros por id. Esperado: A recebe 403/404 em
 * tudo, e o registro de B continua existindo e inalterado.
 *
 * Funciona em staging com sessões reais: informe os cookies de sessão de dois
 * usuários de empresas diferentes (copiados do navegador, ambiente de TESTE):
 *   BASE_URL=https://staging... COOKIE_EMPRESA_A='sb-...=...' COOKIE_EMPRESA_B='sb-...=...' \
 *   node --experimental-strip-types --test scripts/regressao/isolamento-duas-empresas.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3100'
const A = process.env.COOKIE_EMPRESA_A
const B = process.env.COOKIE_EMPRESA_B
const pular = !A || !B ? 'defina COOKIE_EMPRESA_A e COOKIE_EMPRESA_B' : false

async function api(cookie: string, metodo: string, caminho: string, corpo?: unknown) {
  const res = await fetch(`${BASE_URL}/api${caminho}`, {
    method: metodo,
    headers: { cookie, 'content-type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  let json: any = null
  try { json = await res.json() } catch { /* corpo vazio */ }
  return { status: res.status, json }
}

function idDe(json: any): string {
  return json?.data?.id ?? json?.id ?? json?.data?.cliente?.id
}

const sufixo = Date.now().toString(36)
const RECURSOS: Array<{ nome: string; criar: (ctx: { clienteId?: string }) => unknown; metodos: string[] }> = [
  { nome: 'clientes', criar: () => ({ nome: `Cliente B ${sufixo}`, status: 'ATIVO' }), metodos: ['GET', 'PATCH', 'DELETE'] },
  { nome: 'leads', criar: () => ({ nome: `Lead B ${sufixo}`, origem: 'SITE', estagio: 'CONTATO', temperatura: 'MORNO' }), metodos: ['GET', 'PATCH', 'DELETE'] },
  { nome: 'tarefas', criar: () => ({ titulo: `Tarefa B ${sufixo}`, status: 'PENDENTE', prioridade: 'MEDIA', tipo: 'TAREFA' }), metodos: ['PATCH', 'DELETE'] },
  { nome: 'transacoes', criar: () => ({ tipo: 'RECEITA', descricao: `Receita B ${sufixo}`, valor: 123.45, status: 'PENDENTE', vencimento: new Date().toISOString() }), metodos: ['PATCH', 'DELETE'] },
  { nome: 'implantacoes', criar: ({ clienteId }) => ({ titulo: `Implantação B ${sufixo}`, clienteId, status: 'PENDENTE' }), metodos: ['PATCH', 'DELETE'] },
]

test('isolamento: A não acessa nem altera registros de B', { skip: pular }, async (t) => {
  const ctx: { clienteId?: string } = {}
  for (const r of RECURSOS) {
    await t.test(r.nome, async () => {
      const criado = await api(B!, 'POST', `/${r.nome}`, r.criar(ctx))
      assert.ok(criado.status >= 200 && criado.status < 300, `B não conseguiu criar ${r.nome}: ${criado.status} ${JSON.stringify(criado.json)?.slice(0, 200)}`)
      const id = idDe(criado.json)
      assert.ok(id, `resposta de criação sem id: ${JSON.stringify(criado.json)?.slice(0, 200)}`)
      if (r.nome === 'clientes') ctx.clienteId = id

      for (const metodo of r.metodos) {
        const tentativa = await api(A!, metodo, `/${r.nome}/${id}`, metodo === 'PATCH' ? { nome: 'INVADIDO', titulo: 'INVADIDO', descricao: 'INVADIDO' } : undefined)
        assert.ok([403, 404].includes(tentativa.status), `A fez ${metodo} /${r.nome}/${id} e recebeu ${tentativa.status}`)
      }

      const lista = await api(B!, 'GET', `/${r.nome}`)
      const texto = JSON.stringify(lista.json)
      assert.ok(texto.includes(id), `registro de B sumiu da listagem de ${r.nome} depois das tentativas de A`)
      assert.ok(!texto.includes('INVADIDO'), `registro de B foi alterado por A em ${r.nome}`)

      const listaA = await api(A!, 'GET', `/${r.nome}`)
      assert.ok(!JSON.stringify(listaA.json).includes(id), `registro de B aparece na listagem de A em ${r.nome}`)
    })
  }
})
