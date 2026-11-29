// P107-B — integridade dos eventos (banco LOCAL/descartável, dados sintéticos).
// Rodar: npm run test:integracao
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { obterEventBus, type EventoPonteDigital } from '@/engine/cognitive-bus'
import { criarEventPublisherPersistente } from '@/engine/event-store'
import { reprocessarDeadLetter } from '@/engine/dead-letter-reprocessamento'
import { obterEstadoCognitivoCompleto } from '@/engine/cognitive-orchestrator'
import { prisma } from '@/lib/prisma'

const pub = criarEventPublisherPersistente('teste-p107')
const bus = obterEventBus()
let A = ''
let B = ''
const TIPO = 'AprendizadoRegistrado' // tipo de domínio sem handlers no app

before(async () => {
  const emps = await prisma.empresa.findMany({ where: { deletedAt: null }, select: { id: true }, take: 2, orderBy: { criadaEm: 'asc' } })
  ;[A, B] = [emps[0].id, emps[1].id]
})
after(async () => {
  await prisma.event.deleteMany({ where: { metadata: { path: ['origem'], equals: 'teste-p107' } } })
  await prisma.$disconnect()
})

const publicar = (tenantId: string, chave?: string, data: unknown = { t: 1 }) =>
  pub.publish({ eventType: TIPO, aggregateId: tenantId, aggregateType: 'Empresa', data, tenantId, correlationId: randomUUID(), idempotencyKey: chave })

function contarChamadas() {
  let n = 0
  async function contador(_e: EventoPonteDigital) { n++ }
  bus.on(TIPO, contador)
  return { get n() { return n }, soltar: () => bus.off(TIPO, contador) }
}

test('1–2. reabrir/atualizar a página: 1 PainelConsultado por dia, nenhum ContextoAtualizado de leitura', async () => {
  const antes = await prisma.event.count({ where: { tenantId: A, eventType: 'ContextoAtualizado' } })
  for (let i = 0; i < 3; i++) await obterEstadoCognitivoCompleto(A)
  await new Promise((r) => setTimeout(r, 800)) // publicações em segundo plano
  const painel = await prisma.event.count({ where: { tenantId: A, eventType: 'PainelConsultado', criadoEm: { gte: new Date(Date.now() - 86_400_000) } } })
  assert.equal(painel, 1)
  assert.equal(await prisma.event.count({ where: { tenantId: A, eventType: 'ContextoAtualizado' } }), antes)
})

test('3. requisição repetida com a mesma chave: 1 registro, handler chamado 1 vez', async () => {
  const c = contarChamadas()
  const chave = `rep-${randomUUID()}`
  const r1 = await publicar(A, chave)
  const r2 = await publicar(A, chave)
  c.soltar()
  assert.equal(r1.duplicado, undefined)
  assert.equal(r2.duplicado, true)
  assert.equal(c.n, 1)
  assert.equal(await prisma.event.count({ where: { tenantId: A, idempotencyKey: chave } }), 1)
})

test('4. concorrência: 20 publicações simultâneas da mesma operação → 1 registro e 1 entrega', async () => {
  const c = contarChamadas()
  const chave = `conc-${randomUUID()}`
  const rs = await Promise.all(Array.from({ length: 20 }, () => publicar(A, chave)))
  c.soltar()
  assert.equal(rs.filter((r) => !r.duplicado).length, 1)
  assert.equal(c.n, 1)
  assert.equal(await prisma.event.count({ where: { tenantId: A, idempotencyKey: chave } }), 1)
})

test('8. acontecimentos legítimos repetidos (sem chave) são preservados', async () => {
  const marca = randomUUID()
  await publicar(A, undefined, { marca })
  await publicar(A, undefined, { marca })
  assert.equal(await prisma.event.count({ where: { tenantId: A, payload: { path: ['marca'], equals: marca } } }), 2)
})

test('9. mesma chave em empresas diferentes: cada uma tem o seu registro', async () => {
  const chave = `iso-${randomUUID()}`
  await publicar(A, chave)
  await publicar(B, chave)
  assert.equal(await prisma.event.count({ where: { idempotencyKey: chave } }), 2)
})

test('evento sem nenhum handler fica SEM_HANDLER (não "processado")', async () => {
  const r = await publicar(A, `sem-${randomUUID()}`)
  const ev = await prisma.event.findUniqueOrThrow({ where: { id: r.eventId! } })
  assert.equal(ev.status, 'SEM_HANDLER')
  assert.equal(ev.categoria, 'DOMINIO')
})

test('5–7. falha temporária → dead letter → retry recupera uma vez; reprocesso repetido/concorrente não reexecuta', async () => {
  let falhar = true
  let execucoes = 0
  async function handlerInstavel(_e: EventoPonteDigital) {
    execucoes++
    if (falhar) throw new Error('connect ETIMEDOUT 10.0.0.9')
  }
  bus.on(TIPO, handlerInstavel)
  try {
    const r = await publicar(A, `tmp-${randomUUID()}`)
    const dl = await prisma.deadLetter.findFirstOrThrow({ where: { eventId: r.eventId! } })
    assert.equal(dl.classeFalha, 'TEMPORARIA')
    assert.ok(dl.proximaTentativaEm)
    assert.equal((dl.payload as Record<string, unknown>)._resumido, true)

    // antes da hora: indisponível
    assert.equal((await reprocessarDeadLetter(dl.id)).situacao, 'INDISPONIVEL')

    falhar = false
    const daqui2min = new Date(Date.now() + 2 * 60_000)
    const [x, y] = await Promise.all([reprocessarDeadLetter(dl.id, { agora: daqui2min }), reprocessarDeadLetter(dl.id, { agora: daqui2min })])
    const situacoes = [x.situacao, y.situacao].sort()
    assert.deepEqual(situacoes, ['INDISPONIVEL', 'RECUPERADO'])
    assert.equal(execucoes, 2) // 1 falha original + 1 recuperação (não 3)
    assert.equal((await reprocessarDeadLetter(dl.id, { agora: daqui2min, forcar: true })).situacao, 'INDISPONIVEL')
    assert.equal((await prisma.deadLetter.findUniqueOrThrow({ where: { id: dl.id } })).status, 'RECUPERADO')
  } finally {
    bus.off(TIPO, handlerInstavel)
  }
})

test('10. falha permanente: sem retry automático; só com forcar após correção', async () => {
  let corrigido = false
  async function handlerComDefeito(_e: EventoPonteDigital) {
    if (!corrigido) throw new TypeError("Cannot read properties of undefined (reading 'x')")
  }
  bus.on(TIPO, handlerComDefeito)
  try {
    const r = await publicar(A, `perm-${randomUUID()}`)
    const ev = await prisma.event.findUniqueOrThrow({ where: { id: r.eventId! } })
    assert.equal(ev.status, 'FALHA')
    const dl = await prisma.deadLetter.findFirstOrThrow({ where: { eventId: r.eventId! } })
    assert.equal(dl.classeFalha, 'PERMANENTE')
    assert.equal(dl.proximaTentativaEm, null)
    assert.equal((await reprocessarDeadLetter(dl.id, { agora: new Date(Date.now() + 86_400_000) })).situacao, 'INDISPONIVEL')
    corrigido = true
    assert.equal((await reprocessarDeadLetter(dl.id, { forcar: true })).situacao, 'RECUPERADO')
  } finally {
    bus.off(TIPO, handlerComDefeito)
  }
})
