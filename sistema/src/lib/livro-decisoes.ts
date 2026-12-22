import { randomUUID } from 'node:crypto'
import { prismaSeguro as prisma } from '@/lib/prisma-tenant-safe'
import { criarEventPublisherPersistente } from '@/engine/event-store'
import { BusinessRuleError, NotFoundError } from '@/lib/app-errors'
import {
  atribuicaoDoResultado, etapaNoLivro, podeDecidir, type Decisao, type StatusAcao,
} from '@/lib/livro-decisoes-regras'

const publisher = criarEventPublisherPersistente('livro-decisoes')

/** P108 — registra a decisão humana UMA vez (UPDATE condicional: sem corrida). */
export async function decidir(empresaId: string, acaoId: string, usuarioId: string, decisao: Decisao, motivo?: string | null) {
  const r = await prisma.acaoCognitiva.updateMany({
    where: { id: acaoId, empresaId, decisao: null, status: 'PENDENTE', deletedAt: null },
    data: { decisao, decididaEm: new Date(), decididaPorId: usuarioId, motivoDecisao: motivo?.slice(0, 500) ?? null },
  })
  if (r.count === 0) {
    const a = await prisma.acaoCognitiva.findFirst({ where: { id: acaoId, empresaId, deletedAt: null }, select: { decisao: true, status: true } })
    if (!a) throw new NotFoundError('Recomendação não encontrada')
    const v = podeDecidir({ decisao: a.decisao as Decisao | null, status: a.status as StatusAcao })
    throw new BusinessRuleError(v.ok ? 'Não foi possível registrar a decisão.' : v.motivo)
  }
  await publisher.publish({
    eventType: 'DecisaoTomada', aggregateId: acaoId, aggregateType: 'AcaoCognitiva',
    data: { tipo: 'DECISAO_HUMANA', decisao }, tenantId: empresaId, correlationId: randomUUID(),
    idempotencyKey: `decisao:${acaoId}`,
  })
}

/** Resultado relatado pelo empresário, ligado à ação (atribuição CONFIRMADA). */
export async function registrarResultadoDaAcao(empresaId: string, acaoId: string, descricao: string) {
  const ultimo = await prisma.outcome.findFirst({
    where: { empresaId, acaoCognitivaId: acaoId, deletedAt: null }, orderBy: { criadoEm: 'desc' }, select: { descricao: true },
  })
  if (ultimo?.descricao === descricao) return null // mesmo relato reenviado: não duplica
  const outcome = await prisma.outcome.create({
    data: {
      empresaId, acaoCognitivaId: acaoId, categoria: 'ESTRATEGIA', origem: 'ACAO', descricao: descricao.slice(0, 1000),
      atribuicao: atribuicaoDoResultado(true), evidenciasIds: [],
    },
  })
  await publisher.publish({
    eventType: 'ResultadoRegistrado', aggregateId: outcome.id, aggregateType: 'Outcome',
    data: { acaoId, atribuicao: outcome.atribuicao }, tenantId: empresaId, correlationId: randomUUID(),
    idempotencyKey: `resultado:${outcome.id}`,
  })
  return outcome.id
}

/** O Livro: cada recomendação com decisão, execução, resultados e feedback. */
export async function livroDaEmpresa(empresaId: string) {
  const acoes = await prisma.acaoCognitiva.findMany({
    where: { empresaId, deletedAt: null },
    orderBy: { criadaEm: 'desc' },
    take: 100,
    select: {
      id: true, titulo: true, categoria: true, origem: true, status: true, criadaEm: true,
      decisao: true, decididaEm: true, motivoDecisao: true,
      resultados: { where: { deletedAt: null }, select: { id: true, descricao: true, atribuicao: true, criadoEm: true }, orderBy: { criadoEm: 'asc' } },
      feedbacks: { select: { tipo: true, criadoEm: true } },
      interacoesIa: { select: { id: true, estado: true }, take: 3 },
    },
  })
  return acoes.map((a) => ({ ...a, etapa: etapaNoLivro({ decisao: a.decisao as Decisao | null, status: a.status as StatusAcao }) }))
}
