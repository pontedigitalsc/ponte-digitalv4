import { ehEventoValido } from './event-catalog'
import { after } from 'next/server'
import { EventoPonteDigital, MetadadosEvento, criarEvento, obterEventBus, type FalhaHandler } from './cognitive-bus'

export interface PublicarParams<T = unknown> {
  eventType: string
  aggregateId: string
  aggregateType: string
  data: T
  tenantId: string
  correlationId: string
  causationId?: string
  version?: number
  /** P107-B — chave estável da operação; repetir a mesma chave não entrega de novo. */
  idempotencyKey?: string
}

export interface PublishResult {
  success: boolean
  eventId?: string
  eventType: string
  duplicado?: boolean // P107-B — mesma operação já registrada; nada foi entregue de novo
  error?: string
  persisted: boolean
}

export interface EventPublisherConfig {
  salvarEvento?: SalvarEventoFn
  reservarEvento?: ReservarEventoFn
  origem?: string // P106-E — gravada em metadata.origem
}

/** P106-E — status reflete a entrega real: PROCESSADO ou FALHA (com as falhas para a dead_letters). */
/** P107-B — reserva o evento no banco ANTES da entrega. false = chave já usada (duplicado). */
export type ReservarEventoFn = (evento: EventoPonteDigital, idempotencyKey?: string) => Promise<boolean>

export type SalvarEventoFn = (
  evento: EventoPonteDigital,
  entrega?: { status: 'PROCESSADO' | 'FALHA' | 'SEM_HANDLER'; falhas: FalhaHandler[] }
) => Promise<void>

export class EventValidationError extends Error {
  constructor(
    message: string,
    public campo: string
  ) {
    super(message)
    this.name = 'EventValidationError'
  }
}

export class EventPublisherError extends Error {
  constructor(
    message: string,
    public eventType: string
  ) {
    super(message)
    this.name = 'EventPublisherError'
  }
}

export class EventPublisher {
  private salvarEvento?: SalvarEventoFn
  private reservarEvento?: ReservarEventoFn
  private origem?: string

  constructor(config: EventPublisherConfig = {}) {
    this.salvarEvento = config.salvarEvento
    this.reservarEvento = config.reservarEvento
    this.origem = config.origem
  }

  /**
   * P107-B — publicações chamadas com `void` (sem esperar) eram cortadas quando a
   * função serverless congela após responder. `after()` mantém a requisição viva
   * até a gravação terminar; fora de uma requisição (rotinas, scripts) não se aplica.
   */
  publish<T>(params: PublicarParams<T>): Promise<PublishResult> {
    const promessa = this.publicarAgora(params)
    try {
      after(promessa.then(() => undefined, () => undefined))
    } catch {
      // fora do escopo de uma requisição: segue normalmente
    }
    return promessa
  }

  private async publicarAgora<T>(params: PublicarParams<T>): Promise<PublishResult> {
    try {
      this.validar(params)
      const evento = this.construirEvento(params)
      // P107-B — reserva primeiro: o índice único decide, mesmo sob concorrência.
      if (this.reservarEvento) {
        const reservado = await this.reservarEvento(evento, params.idempotencyKey)
        if (!reservado) {
          return { success: true, eventType: evento.eventType, persisted: false, duplicado: true }
        }
      }
      const entrega = await obterEventBus().emit(evento)
      const falhas = entrega?.falhas ?? []
      if (this.salvarEvento) {
        const status = falhas.length ? 'FALHA' : (entrega?.handlers ?? 0) === 0 ? 'SEM_HANDLER' : 'PROCESSADO'
        await this.salvarEvento(evento, { status, falhas })
      }
      return { success: true, eventId: evento.eventId, eventType: evento.eventType, persisted: !!this.salvarEvento }
    } catch (err) {
      if (err instanceof EventValidationError) {
        throw err
      }
      const msg = err instanceof Error ? err.message : 'Erro desconhecido'
      return { success: false, eventType: params.eventType, error: msg, persisted: false }
    }
  }

  private validar<T>(params: PublicarParams<T>): void {
    if (!params.eventType || typeof params.eventType !== 'string') {
      throw new EventValidationError('eventType e obrigatorio', 'eventType')
    }
    if (!ehEventoValido(params.eventType)) {
      throw new EventValidationError(`Tipo invalido: ${params.eventType}`, 'eventType')
    }
    if (!params.aggregateId || typeof params.aggregateId !== 'string') {
      throw new EventValidationError('aggregateId e obrigatorio', 'aggregateId')
    }
    if (!params.aggregateType || typeof params.aggregateType !== 'string') {
      throw new EventValidationError('aggregateType e obrigatorio', 'aggregateType')
    }
    if (!params.tenantId || typeof params.tenantId !== 'string') {
      throw new EventValidationError('tenantId e obrigatorio', 'tenantId')
    }
    if (!params.correlationId || typeof params.correlationId !== 'string') {
      throw new EventValidationError('correlationId e obrigatorio', 'correlationId')
    }
    if (params.data === undefined || params.data === null) {
      throw new EventValidationError('payload (data) e obrigatorio', 'data')
    }
  }

  private construirEvento<T>(params: PublicarParams<T>): EventoPonteDigital<T> {
    const metadata: MetadadosEvento = {
      tenantId: params.tenantId,
      correlationId: params.correlationId,
      causationId: params.causationId,
      ...(this.origem ? { origem: this.origem } : {}),
    }
    return criarEvento(
      params.eventType,
      params.aggregateId,
      params.aggregateType,
      params.data,
      metadata,
      params.version
    )
  }
}
