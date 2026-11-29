// P107-D — contexto estruturado (banco LOCAL/descartável, dados sintéticos).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { registrarAtributo, obterContexto } from '@/lib/contexto-empresa'
import { prisma } from '@/lib/prisma'

let A = ''
let B = ''
before(async () => {
  const e = await prisma.empresa.findMany({ where: { deletedAt: null }, select: { id: true }, take: 2, orderBy: { criadaEm: 'asc' } })
  ;[A, B] = [e[0].id, e[1].id]
  await prisma.contextoEmpresa.deleteMany({ where: { empresaId: { in: [A, B] }, chave: { in: ['nicho', 'faixaColaboradores'] } } })
})
after(async () => {
  await prisma.contextoEmpresa.deleteMany({ where: { empresaId: { in: [A, B] }, chave: { in: ['nicho', 'faixaColaboradores'] } } })
  await prisma.$disconnect()
})

test('concorrência: 10 declarações simultâneas → exatamente 1 valor ATUAL', async () => {
  const valores = ['2_a_5', '6_a_20', '21_a_50', 'so_o_dono', 'mais_de_50']
  await Promise.allSettled(Array.from({ length: 10 }, (_, i) =>
    registrarAtributo(A, { chave: 'faixaColaboradores', valor: valores[i % 5], origem: 'DECLARADO', fonteTipo: 'tela' })))
  assert.equal(await prisma.contextoEmpresa.count({ where: { empresaId: A, chave: 'faixaColaboradores', situacao: 'ATUAL' } }), 1)
})

test('importado → declarado corrige (histórico preservado); inferido divergente vira contradição', async () => {
  assert.equal(await registrarAtributo(A, { chave: 'nicho', valor: 'metalurgica', origem: 'IMPORTADO', fonteTipo: 'solicitacao_founder' }), 'gravado')
  assert.equal(await registrarAtributo(A, { chave: 'nicho', valor: 'serralheria', origem: 'DECLARADO', fonteTipo: 'tela' }), 'substituido')
  assert.equal(await registrarAtributo(A, { chave: 'nicho', valor: 'marcenaria', origem: 'INFERIDO', fonteTipo: 'assistente', confianca: 0.6 }), 'contradicao')
  const ctx = (await obterContexto(A)).find((a) => a.chave === 'nicho')!
  assert.equal(ctx.valor, 'serralheria') // inferido NÃO trocou o declarado
  assert.equal(ctx.origem, 'DECLARADO')
  assert.equal(ctx.contestado, true) // motivo legítimo para perguntar
  assert.equal(await prisma.contextoEmpresa.count({ where: { empresaId: A, chave: 'nicho' } }), 3) // histórico
  // a pessoa confirma: contradição resolvida
  await registrarAtributo(A, { chave: 'nicho', valor: 'serralheria', origem: 'DECLARADO', fonteTipo: 'tela', confirmar: true })
})

test('isolamento: o contexto de A não aparece para B', async () => {
  assert.equal((await obterContexto(B)).some((a) => a.valor === 'serralheria'), false)
})

test('desconhecido explícito é informação (null), não suposição', async () => {
  assert.equal(await registrarAtributo(B, { chave: 'nicho', valor: null, origem: 'DECLARADO', fonteTipo: 'tela' }), 'gravado')
  assert.equal((await obterContexto(B)).find((a) => a.chave === 'nicho')!.valor, null)
})
