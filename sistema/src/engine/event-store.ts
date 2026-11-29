import { prismaSeguro as prisma } from '@/lib/prisma-tenant-safe'
import { EventPublisher, type SalvarEventoFn, type ReservarEventoFn } from './event-publisher'
import { categoriaDoEvento, classificarFalha, proximaTentativaEm, resumirPayloadParaFalha } from './event-semantica'
import { DeadLetterQueue, type SalvarDeadLetterFn } from './dead-letter-queue'
import type { EventoPonteDigital } from './cognitive-bus'
import type { DeadLetterEntry } from './dead-letter-queue'

export interface SalvarEventoParams {
  evento: EventoPonteDigital
  status?: 'PENDENTE' | 'PROCESSADO' | 'FALHA'
}

export interface SalvarDeadLetterParams {
  entry: DeadLetterEntry
}

export interface EventoPersistido {
  id: string
  eventType: string
  aggregateId: string
  aggregateType: string
  tenantId: string
  correlationId: string
  causationId: string | null
  version: number
  payload: unknown
  metadata: unknown
  status: string
  occurredAt: Date
  criadoEm: Date
  processadoEm: Date | null
  tentativas: number
}

export interface DeadLetterPersistido {
  id: string
  eventId: string | null
  eventType: string
  aggregateId: string
  aggregateType: string
  tenantId: string
  correlationId: string
  handlerName: string
  payload: unknown
  errorName: string
  errorMessage: string
  error: string
  stack: string | null
  tentativas: number
  occurredAt: Date
  failedAt: Date
  criadoEm: Date
}

export async function salvarEvento(params: SalvarEventoParams): Promise<EventoPersistido> {
  const { evento, status = 'PENDENTE' } = params
  const event = await prisma.event.create({
    data: {
      id: evento.eventId,
      eventType: evento.eventType,
      aggregateId: evento.aggregateId,
      aggregateType: evento.aggregateType,
      tenantId: evento.metadata.tenantId,
      correlationId: evento.metadata.correlationId,
      causationId: evento.metadata.causationId ?? null,
      version: evento.version,
      payload: evento.data as Record<string, unknown>,
      metadata: { ...evento.metadata },
      status,
      occurredAt: evento.occurredAt,
      processadoEm: status === 'PROCESSADO' ? new Date() : null,
      tentativas: 0,
    },
  })
  return event
}

export async function salvarDeadLetter(params: SalvarDeadLetterParams): Promise<DeadLetterPersistido> {
  const { entry } = params
  const dl = await prisma.deadLetter.create({
    data: {
      eventId: entry.eventId,
      eventType: entry.eventType,
      aggregateId: entry.aggregateId,
      aggregateType: entry.aggregateType,
      tenantId: entry.tenantId,
      correlationId: entry.correlationId,
      handlerName: entry.handlerName,
      payload: entry.payload as Record<string, unknown>,
      errorName: entry.errorName,
      errorMessage: entry.errorMessage,
      error: `${entry.errorName}: ${entry.errorMessage}`,
      stack: entry.stack ?? null,
      tentativas: entry.retryCount,
      occurredAt: entry.occurredAt,
      failedAt: entry.failedAt,
    },
  })
  return dl
}

export async function atualizarStatusEvento(
  tenantId: string,
  eventId: string,
  status: 'PROCESSADO' | 'FALHA'
): Promise<void> {
  // P105 / C2 — sempre filtrar pela empresa dona do evento (o guard de
  // isolamento rejeita updates sem tenantId). updateMany permite id + tenantId.
  await prisma.event.updateMany({
    where: { id: eventId, tenantId },
    data: {
      status,
      processadoEm: status === 'PROCESSADO' ? new Date() : undefined,
      tentativas: { increment: 1 },
    },
  })
}

export async function listarEventos(
  tenantId: string,
  options?: { eventType?: string; status?: string; limit?: number }
): Promise<EventoPersistido[]> {
  const where: Record<string, unknown> = { tenantId }
  if (options?.eventType) where.eventType = options.eventType
  if (options?.status) where.status = options.status
  return prisma.event.findMany({
    where,
    orderBy: { criadoEm: 'desc' },
    take: options?.limit ?? 50,
  })
}

export async function listarDeadLetters(
  tenantId: string,
  options?: { eventType?: string; handlerName?: string; limit?: number }
): Promise<DeadLetterPersistido[]> {
  const where: Record<string, unknown> = { tenantId }
  if (options?.eventType) where.eventType = options.eventType
  if (options?.handlerName) where.handlerName = options.handlerName
  return prisma.deadLetter.findMany({
    where,
    orderBy: { criadoEm: 'desc' },
    take: options?.limit ?? 50,
  })
}

export async function contarEventos(tenantId: string): Promise<{ pendentes: number; processados: number; falhas: number }> {
  const [pendentes, processados, falhas] = await Promise.all([
    prisma.event.count({ where: { tenantId, status: 'PENDENTE' } }),
    prisma.event.count({ where: { tenantId, status: 'PROCESSADO' } }),
    prisma.event.count({ where: { tenantId, status: 'FALHA' } }),
  ])
  return { pendentes, processados, falhas }
}

// ─── P107-B — reserva idempotente + conclusão ─────────────────────────────
function camposDoEvento(evento: EventoPonteDigital) {
  return {
    id: evento.eventId,
    eventType: evento.eventType,
    aggregateId: evento.aggregateId,
    aggregateType: evento.aggregateType,
    tenantId: evento.metadata.tenantId,
    correlationId: evento.metadata.correlationId,
    causationId: evento.metadata.causationId ?? null,
    version: evento.version, // versão do FORMATO do evento (não é sequência do agregado)
    payload: evento.data as Record<string, unknown>,
    metadata: { ...evento.metadata },
    occurredAt: evento.occurredAt,
    categoria: categoriaDoEvento(evento.eventType),
  }
}

/** INSERT ... ON CONFLICT DO NOTHING: o índice único (tenantId, idempotencyKey) decide. */
export const reservarEvento: ReservarEventoFn = async (evento, idempotencyKey) => {
  const r = await prisma.event.createMany({
    data: [{ ...camposDoEvento(evento), status: 'PENDENTE', idempotencyKey: idempotencyKey ?? null, tentativas: 0 }],
    skipDuplicates: true,
  })
  return r.count === 1
}

export function criarSalvarEventoFn(): SalvarEventoFn {
  return async (evento, entrega) => {
    const status = entrega?.status ?? 'PENDENTE'
    // já reservado: só conclui (tenantId no filtro — guard multiempresa)
    await prisma.event.updateMany({
      where: { id: evento.eventId, tenantId: evento.metadata.tenantId },
      data: { status, processadoEm: status === 'PROCESSADO' ? new Date() : null, tentativas: { increment: 1 } },
    })
    // P106-E/P107-B — cada handler que falhou vira dead letter, já classificada
    for (const falha of entrega?.falhas ?? []) {
      const classe = classificarFalha(falha.erro.name, falha.erro.message)
      await prisma.deadLetter.create({
        data: {
          eventId: evento.eventId,
          eventType: evento.eventType,
          aggregateId: evento.aggregateId,
          aggregateType: evento.aggregateType,
          tenantId: evento.metadata.tenantId,
          correlationId: evento.metadata.correlationId,
          handlerName: falha.handlerName,
          payload: resumirPayloadParaFalha(evento.data) as Record<string, unknown>, // sem dados do negócio
          errorName: falha.erro.name,
          errorMessage: falha.erro.message.slice(0, 1000),
          error: `${falha.erro.name}: ${falha.erro.message.slice(0, 500)}`,
          stack: falha.erro.stack?.slice(0, 4000),
          tentativas: 0,
          occurredAt: evento.occurredAt,
          failedAt: new Date(),
          status: 'PENDENTE', // aguarda inspeção (permanente) ou nova tentativa (temporária)
          classeFalha: classe,
          proximaTentativaEm: proximaTentativaEm(classe, 0, new Date()),
        },
      })
    }
  }
}

export function criarSalvarDeadLetterFn(): SalvarDeadLetterFn {
  return async (entry: DeadLetterEntry) => {
    await salvarDeadLetter({ entry })
  }
}

export function criarEventPublisherPersistente(origem = 'motor-cognitivo'): EventPublisher {
  return new EventPublisher({ salvarEvento: criarSalvarEventoFn(), reservarEvento, origem })
}

export function criarDeadLetterQueuePersistente(): DeadLetterQueue {
  return new DeadLetterQueue({ salvarDeadLetter: criarSalvarDeadLetterFn() })
}
