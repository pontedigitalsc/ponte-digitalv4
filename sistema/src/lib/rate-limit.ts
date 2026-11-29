import { NextResponse } from 'next/server'
import { MemoryRateLimitProvider, type RateLimitResult, type RateLimitProvider } from './rate-limit-provider'
import { RATE_LIMIT_CONFIG, type RateLimitConfigName } from './rate-limit-config'
import { RateLimitError } from './app-errors'

import { createLogger } from './logger'
import { checarNoPostgres } from './rate-limit-postgres'
import { ServiceUnavailableError } from './app-errors'
import { limiteEmMemoria } from './rate-limit-config'

const log = createLogger('lib', 'rate-limit')

// P106-D — padrão: Postgres (compartilhado entre instâncias) em produção.
// RATE_LIMIT_PROVIDER=memory força memória (desenvolvimento/testes sem banco).
// Se o banco falhar, cai para memória da instância — o limite continua valendo,
// só que por instância — e registra aviso (nunca deixa de limitar).
let memoria: RateLimitProvider | null = null

function getMemoria(): RateLimitProvider {
  if (!memoria) memoria = new MemoryRateLimitProvider()
  return memoria
}

function usarPostgres(): boolean {
  const escolhido = process.env.RATE_LIMIT_PROVIDER?.trim().toLowerCase()
  if (escolhido === 'memory') return false
  if (escolhido === 'postgres') return true
  return process.env.NODE_ENV === 'production'
}

export async function checkRateLimit(key: string, configName: RateLimitConfigName): Promise<RateLimitResult> {
  const config = RATE_LIMIT_CONFIG[configName]
  if (usarPostgres()) {
    try {
      return await checarNoPostgres(key, config.maxRequests, config.windowMs)
    } catch (err) {
      log.error('Limite distribuído indisponível', {
        details: { config: configName, politica: config.seBancoFalhar, erro: err instanceof Error ? err.message.slice(0, 120) : 'desconhecido' },
      })
      // P107-A — alto custo / público sujeito a abuso: recusa (nunca libera sem limite)
      if (config.seBancoFalhar === 'recusar') throw new ServiceUnavailableError()
      return getMemoria().check(`${configName}:${key}`, limiteEmMemoria(config.maxRequests), config.windowMs)
    }
  }
  return getMemoria().check(key, config.maxRequests, config.windowMs)
}

export async function assertRateLimit(key: string, configName: RateLimitConfigName): Promise<RateLimitResult> {
  const result = await checkRateLimit(key, configName)
  if (!result.allowed) {
    throw new RateLimitError('Muitas requisições. Tente novamente mais tarde.', {
      details: {
        retryAfter: result.retryAfter,
        limit: result.limit,
        remaining: result.remaining,
        resetAt: result.resetAt,
      },
    })
  }
  return result
}

export function buildRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)),
    'Retry-After': String(result.retryAfter),
  }
}

export function buildRateLimitResponse(result: RateLimitResult): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: 'Muitas requisições. Tente novamente mais tarde.',
      code: 'RATE_LIMIT_ERROR',
      retryAfter: result.retryAfter,
      limit: result.limit,
      remaining: result.remaining,
      resetAt: result.resetAt,
    },
    {
      status: 429,
      headers: buildRateLimitHeaders(result),
    }
  )
}

/** Mutações genéricas autenticadas: 60/min por usuário (mesmo provedor distribuído). */
export async function checarLimiteMutacao(usuarioId: string): Promise<Response | null> {
  const result = await checkRateLimit(`mutacao:${usuarioId}`, 'API_GERAL')
  if (result.allowed) return null
  return new Response(
    JSON.stringify({ error: `Muitas requisições. Tente novamente em ${result.retryAfter}s.` }),
    { status: 429, headers: { 'Content-Type': 'application/json', ...buildRateLimitHeaders(result) } }
  )
}

/** Só para testes. */
export function resetRateLimiter(): void {
  memoria?.clear()
  memoria = null
}
