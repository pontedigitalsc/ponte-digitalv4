import { createHash } from 'node:crypto'
import type { RateLimitResult } from './rate-limit-provider.ts'

// P106-D — cálculo puro da janela fixa (testável sem banco).
export function hashChave(chave: string, janelaMs: number): string {
  return createHash('sha256').update(`${janelaMs}:${chave}`).digest('hex')
}

export function calcularJanela(agora: number, janelaMs: number) {
  const janela = Math.floor(agora / janelaMs)
  return { janela, resetAt: (janela + 1) * janelaMs }
}

export function montarResultado(contagem: number, max: number, resetAt: number, agora: number): RateLimitResult {
  const permitido = contagem <= max
  return {
    allowed: permitido,
    limit: max,
    remaining: Math.max(0, max - contagem),
    resetAt,
    retryAfter: Math.max(1, Math.ceil((resetAt - agora) / 1000)),
  }
}
