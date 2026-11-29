/**
 * P107-B — inspeção e reprocessamento seguro de dead letters.
 *
 * Registrar uma falha não é recuperá-la. Regras:
 *  - Reserva atômica (UPDATE condicional PENDENTE → REPROCESSANDO): dois operadores
 *    ou duas execuções nunca reprocessam a mesma falha ao mesmo tempo.
 *  - Reexecuta SÓ o handler que falhou, com o evento ORIGINAL (tabela eventos);
 *    a dead letter guarda apenas um resumo sem dados do negócio.
 *  - Temporária: até MAX_TENTATIVAS_DLQ, com espera crescente. Permanente: só com
 *    `forcar` (após correção de código). Esgotou → DESCARTADO (terminal).
 *  - Eventos derivados publicados pelo handler usam chave por causa (P107-B):
 *    reprocessar não gera segunda decisão/ação/registro cognitivo equivalente.
 */
import { prisma } from '@/lib/prisma'
import { obterEventBus, type EventoPonteDigital } from './cognitive-bus'
import { classificarFalha, proximaTentativaEm, type ClasseFalha } from './event-semantica'

export type ResultadoReprocessamento =
  | { situacao: 'RECUPERADO' }
  | { situacao: 'FALHOU'; proximaTentativaEm: Date | null; terminal: boolean }
  | { situacao: 'INDISPONIVEL'; motivo: string }

/** Lista sem payload, stack nem mensagens longas (visão administrativa segura). */
export async function listarDeadLetters(filtro: { tenantId?: string; status?: string } = {}) {
  return prisma.deadLetter.findMany({
    where: { deletedAt: null, ...(filtro.tenantId ? { tenantId: filtro.tenantId } : {}), ...(filtro.status ? { status: filtro.status } : {}) },
    select: {
      id: true, tenantId: true, eventType: true, handlerName: true, errorName: true, classeFalha: true,
      status: true, tentativas: true, proximaTentativaEm: true, failedAt: true, resolvidoEm: true,
    },
    orderBy: { failedAt: 'desc' },
    take: 200,
  })
}

export async function reprocessarDeadLetter(id: string, opcoes: { forcar?: boolean; agora?: Date } = {}): Promise<ResultadoReprocessamento> {
  const agora = opcoes.agora ?? new Date()

  // 1. reserva atômica
  const reservada = await prisma.deadLetter.updateMany({
    where: {
      id,
      status: 'PENDENTE',
      deletedAt: null,
      ...(opcoes.forcar ? {} : { classeFalha: 'TEMPORARIA', proximaTentativaEm: { lte: agora } }),
    },
    data: { status: 'REPROCESSANDO' },
  })
  if (reservada.count === 0) {
    return { situacao: 'INDISPONIVEL', motivo: 'não está pendente, ainda não chegou a hora, é permanente (use forcar) ou outro processo já reservou' }
  }

  const dl = await prisma.deadLetter.findUniqueOrThrow({ where: { id } })
  const liberar = (motivo: string) =>
    prisma.deadLetter.update({ where: { id }, data: { status: 'PENDENTE', ultimoErro: motivo } }).then(() => ({ situacao: 'INDISPONIVEL' as const, motivo }))

  // 2. evento original e handler específico
  const original = dl.eventId
    ? await prisma.event.findFirst({ where: { id: dl.eventId, tenantId: dl.tenantId } })
    : null
  if (!original) return liberar('evento original não encontrado')
  const handler = obterEventBus().handlerPorNome(dl.eventType, dl.handlerName)
  if (!handler) return liberar(`handler ${dl.handlerName} não está registrado nesta instância`)

  const evento: EventoPonteDigital = {
    eventId: original.id,
    eventType: original.eventType,
    aggregateId: original.aggregateId,
    aggregateType: original.aggregateType,
    version: original.version,
    occurredAt: original.occurredAt,
    data: original.payload,
    metadata: { ...(original.metadata as Record<string, unknown>), tenantId: original.tenantId, correlationId: original.correlationId },
  } as EventoPonteDigital

  // 3. reexecuta
  try {
    await handler(evento)
    await prisma.deadLetter.update({ where: { id }, data: { status: 'RECUPERADO', resolvidoEm: new Date(), tentativas: { increment: 1 } } })
    return { situacao: 'RECUPERADO' }
  } catch (err) {
    const erro = err instanceof Error ? err : new Error(String(err))
    const classe: ClasseFalha = classificarFalha(erro.name, erro.message)
    const tentativas = dl.tentativas + 1
    const proxima = proximaTentativaEm(classe, tentativas, new Date())
    const terminal = proxima === null && (classe === 'TEMPORARIA' || tentativas >= 3)
    await prisma.deadLetter.update({
      where: { id },
      data: {
        status: terminal ? 'DESCARTADO' : 'PENDENTE',
        resolvidoEm: terminal ? new Date() : null,
        tentativas,
        classeFalha: classe,
        proximaTentativaEm: proxima,
        ultimoErro: `${erro.name}: ${erro.message.slice(0, 300)}`,
      },
    })
    return { situacao: 'FALHOU', proximaTentativaEm: proxima, terminal }
  }
}

/** Encerrar manualmente (ex.: falha sem solução). Não apaga: fica registrado. */
export async function descartarDeadLetter(id: string, motivo: string) {
  const r = await prisma.deadLetter.updateMany({
    where: { id, status: { in: ['PENDENTE'] } },
    data: { status: 'DESCARTADO', resolvidoEm: new Date(), ultimoErro: `descartado: ${motivo.slice(0, 200)}` },
  })
  return r.count === 1
}
