// P108 — Livro de Decisões (banco LOCAL/descartável, dados sintéticos).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { decidir, registrarResultadoDaAcao, livroDaEmpresa } from '@/lib/livro-decisoes'
import { prisma } from '@/lib/prisma'

let A = ''
let B = ''
let usuarioA = ''
const criadas: string[] = []
async function novaAcao(empresaId: string) {
  const a = await prisma.acaoCognitiva.create({ data: { empresaId, titulo: 'P108 sintética', descricao: 'teste', categoria: 'FINANCEIRO' } })
  criadas.push(a.id)
  return a.id
}
before(async () => {
  const e = await prisma.empresa.findMany({ where: { deletedAt: null }, select: { id: true }, take: 2, orderBy: { criadaEm: 'asc' } })
  ;[A, B] = [e[0].id, e[1].id]
  usuarioA = (await prisma.usuario.findFirstOrThrow({ where: { empresaId: A } })).id
})
after(async () => {
  await prisma.outcome.deleteMany({ where: { acaoCognitivaId: { in: criadas } } })
  await prisma.event.deleteMany({ where: { aggregateId: { in: criadas } } })
  await prisma.acaoCognitiva.deleteMany({ where: { id: { in: criadas } } })
  await prisma.$disconnect()
})

test('decisão é única, mesmo com 10 tentativas simultâneas; gera 1 evento', async () => {
  const id = await novaAcao(A)
  const rs = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => decidir(A, id, usuarioA, i % 2 ? 'ACEITA' : 'ADAPTADA')))
  assert.equal(rs.filter((r) => r.status === 'fulfilled').length, 1)
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(await prisma.event.count({ where: { tenantId: A, idempotencyKey: `decisao:${id}` } }), 1)
  const a = await prisma.acaoCognitiva.findUniqueOrThrow({ where: { id } })
  assert.ok(a.decididaEm && a.decididaPorId === usuarioA)
})

test('outra empresa não decide recomendação alheia', async () => {
  const id = await novaAcao(A)
  await assert.rejects(decidir(B, id, usuarioA, 'ACEITA'), /não encontrada/)
})

test('resultado ligado à ação, confirmado pelo empresário; reenvio igual não duplica', async () => {
  const id = await novaAcao(A)
  await decidir(A, id, usuarioA, 'ACEITA')
  const r1 = await registrarResultadoDaAcao(A, id, 'Caixa da semana fechou positivo')
  const r2 = await registrarResultadoDaAcao(A, id, 'Caixa da semana fechou positivo')
  assert.ok(r1); assert.equal(r2, null)
  const o = await prisma.outcome.findUniqueOrThrow({ where: { id: r1! } })
  assert.equal(o.atribuicao, 'CONFIRMADA')
  const item = (await livroDaEmpresa(A)).find((x) => x.id === id)!
  assert.equal(item.etapa, 'DECIDIDA')
  assert.equal(item.resultados.length, 1)
})

test('recusa também é conhecimento: fica no Livro como RECUSADA', async () => {
  const id = await novaAcao(A)
  await decidir(A, id, usuarioA, 'RECUSADA', 'Não cabe no caixa agora')
  const item = (await livroDaEmpresa(A)).find((x) => x.id === id)!
  assert.equal(item.etapa, 'RECUSADA')
  assert.equal(item.motivoDecisao, 'Não cabe no caixa agora')
  assert.equal((await livroDaEmpresa(B)).some((x) => x.id === id), false)
})
