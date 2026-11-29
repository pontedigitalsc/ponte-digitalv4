// P106-E — integração (banco local/descartável, NUNCA produção):
// sucesso → eventos.status=PROCESSADO; handler com erro → FALHA + linha em dead_letters.
// Rodar: npm run test:integracao  (exige DATABASE_URL de banco local/descartável)
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { obterEventBus } from '@/engine/cognitive-bus'
import { criarEventPublisherPersistente } from '@/engine/event-store'
import { prisma } from '@/lib/prisma'

const TENANT = 'emp_plat_sint' // empresa sintética
const publisher = criarEventPublisherPersistente('teste-p106')

after(async () => { await prisma.$disconnect() })

test('evento entregue sem erro fica PROCESSADO, com origem', async () => {
  // P107-B: precisa haver ao menos um handler; sem nenhum, o status é SEM_HANDLER
  async function handlerOk() {}
  obterEventBus().on('ContextoAtualizado', handlerOk)
  const r = await publisher.publish({ eventType: 'ContextoAtualizado', aggregateId: TENANT, aggregateType: 'Empresa', data: { teste: true }, tenantId: TENANT, correlationId: randomUUID() })
  const ev = await prisma.event.findUniqueOrThrow({ where: { id: r.eventId! } })
  assert.equal(ev.status, 'PROCESSADO')
  assert.ok(ev.processadoEm)
  assert.equal((ev.metadata as { origem?: string }).origem, 'teste-p106')
  obterEventBus().off('ContextoAtualizado', handlerOk)
})

test('handler que falha: evento FALHA e registro na dead_letters', async () => {
  const bus = obterEventBus()
  async function handlerQuebrado() { throw new Error('falha sintética P106') }
  bus.on('ContextoAtualizado', handlerQuebrado)
  try {
    const r = await publisher.publish({ eventType: 'ContextoAtualizado', aggregateId: TENANT, aggregateType: 'Empresa', data: { teste: 'falha' }, tenantId: TENANT, correlationId: randomUUID() })
    const ev = await prisma.event.findUniqueOrThrow({ where: { id: r.eventId! } })
    assert.equal(ev.status, 'FALHA')
    const dl = await prisma.deadLetter.findMany({ where: { eventId: r.eventId! } })
    assert.equal(dl.length, 1)
    assert.equal(dl[0].handlerName, 'handlerQuebrado')
    assert.equal(dl[0].tenantId, TENANT)
    assert.match(dl[0].errorMessage ?? '', /falha sintética/)
  } finally {
    bus.off('ContextoAtualizado', handlerQuebrado)
  }
})
