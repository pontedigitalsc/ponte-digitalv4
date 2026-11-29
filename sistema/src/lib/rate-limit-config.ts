/**
 * Limites por categoria (P107-A). `seBancoFalhar` define o comportamento quando o
 * limite distribuído (Postgres) está indisponível:
 *  - 'recusar': operações de alto custo ou públicas sujeitas a abuso → 503.
 *    Liberar aqui permitiria consumo descontrolado (IA paga, envio de e-mails).
 *  - 'memoria': operações de baixo risco → limite por instância, mais restrito.
 */
export const RATE_LIMIT_CONFIG = {
  ASSISTENTE: { maxRequests: 20, windowMs: 60_000, seBancoFalhar: 'recusar', description: 'IA do assistente por usuário (alto custo)' },
  ASSISTENTE_EMPRESA: { maxRequests: 40, windowMs: 60_000, seBancoFalhar: 'recusar', description: 'IA do assistente por empresa (soma dos usuários)' },
  ASSISTENTE_GLOBAL: { maxRequests: 300, windowMs: 60_000, seBancoFalhar: 'recusar', description: 'Teto global de chamadas de IA (protege o custo total)' },
  CONVERSA: { maxRequests: 30, windowMs: 60_000, seBancoFalhar: 'memoria', description: 'Diagnóstico anônimo por IP' },
  LOGIN: { maxRequests: 10, windowMs: 60_000, seBancoFalhar: 'memoria', description: 'Tentativas de login por IP' },
  CRIAR_CONTA: { maxRequests: 3, windowMs: 60_000, seBancoFalhar: 'recusar', description: 'Cadastro e reenvio de e-mail (pública, envia e-mail)' },
  FOUNDER_SOLICITACAO: { maxRequests: 3, windowMs: 60_000, seBancoFalhar: 'recusar', description: 'Formulário Founder (público)' },
  API_GERAL: { maxRequests: 60, windowMs: 60_000, seBancoFalhar: 'memoria', description: 'Mutações autenticadas por usuário' },
} as const satisfies Record<string, { maxRequests: number; windowMs: number; seBancoFalhar: 'recusar' | 'memoria'; description: string }>

export type RateLimitConfigName = keyof typeof RATE_LIMIT_CONFIG

/** Em memória (sem coordenação entre instâncias) o limite cai pela metade. */
export function limiteEmMemoria(max: number): number {
  return Math.max(1, Math.floor(max / 2))
}
