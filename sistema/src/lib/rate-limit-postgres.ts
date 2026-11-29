import { prisma } from '@/lib/prisma'
import type { RateLimitResult } from './rate-limit-provider'
import { calcularJanela, hashChave, montarResultado } from './rate-limit-janela'

/**
 * P106-D — limite compartilhado entre todas as instâncias (a memória de cada
 * função serverless é isolada, então o limite em memória não protege na Vercel).
 * Janela fixa: uma linha por (chave, janela), incremento atômico no próprio
 * INSERT ... ON CONFLICT — sem corrida entre instâncias.
 */
export async function checarNoPostgres(chave: string, max: number, janelaMs: number): Promise<RateLimitResult> {
  const agora = Date.now()
  const { janela, resetAt } = calcularJanela(agora, janelaMs)
  const linhas = await prisma.$queryRaw<{ contagem: number }[]>`
    INSERT INTO "rate_limits" ("chave", "janela", "contagem", "expiraEm")
    VALUES (${hashChave(chave, janelaMs)}, ${BigInt(janela)}, 1, ${new Date(resetAt)})
    ON CONFLICT ("chave", "janela") DO UPDATE SET "contagem" = "rate_limits"."contagem" + 1
    RETURNING "contagem"`

  // limpeza ocasional das janelas vencidas (barata, sem agendador)
  if (Math.random() < 0.01) {
    prisma.$executeRaw`DELETE FROM "rate_limits" WHERE "expiraEm" < now() - interval '1 hour'`.catch(() => {})
  }

  return montarResultado(Number(linhas[0]?.contagem ?? 1), max, resetAt, agora)
}
