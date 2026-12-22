/**
 * P107-B — semântica dos eventos (regras puras, sem I/O).
 *
 * Três categorias, que NÃO são conhecimento equivalente:
 *  - DOMINIO: acontecimento empresarial ou cognitivo (diagnóstico concluído, decisão, resultado).
 *  - INTERACAO: comportamento na plataforma (painel consultado). Agregado, nunca vira conhecimento.
 *  - OPERACIONAL: funcionamento técnico (ciclos, etapas de pipeline, rotinas agendadas).
 *
 * Idempotência: só eventos que representam UMA operação recebem chave estável.
 * Eventos semelhantes legítimos (duas respostas, duas transações) ficam sem chave
 * — nunca se deduplica por "conteúdo parecido". A unicidade é garantida no banco
 * (índice único tenantId + idempotencyKey), não por consulta prévia.
 */
export type CategoriaEvento = 'DOMINIO' | 'INTERACAO' | 'OPERACIONAL'

const OPERACIONAIS = new Set([
  'CicloCognitivoIniciado', 'CicloCognitivoEtapa', 'CicloCognitivoFinalizado', 'CicloCognitivoFalha',
  'NivelAtivacaoCalculado', 'HipoteseInicialGerada', 'RotinaDiariaIniciada', 'RotinaSemanalIniciada',
  'DadosSincronizados',
  'ContextoAtualizado', // P108 — hoje só o pipeline publica: etapa técnica, não fato do negócio
])
const INTERACOES = new Set(['PainelConsultado', 'ConversaIniciada', 'ComandoExplicito'])

export function categoriaDoEvento(tipo: string): CategoriaEvento {
  if (OPERACIONAIS.has(tipo)) return 'OPERACIONAL'
  if (INTERACOES.has(tipo)) return 'INTERACAO'
  return 'DOMINIO'
}

const dia = (d: Date) => d.toISOString().slice(0, 10)
function semanaIso(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  const diaSemana = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - diaSemana)
  const inicioAno = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  const semana = Math.ceil(((t.getTime() - inicioAno.getTime()) / 86_400_000 + 1) / 7)
  return `${t.getUTCFullYear()}-W${String(semana).padStart(2, '0')}`
}

/** Chaves estáveis por operação (o tenant entra no índice único, não na chave). */
export const chaveIdempotencia = {
  diagnosticoConcluido: (conversaOuCorrelacao: string) => `diagnostico-concluido:${conversaOuCorrelacao}`,
  identidadeCriada: (empresaId: string) => `identidade-criada:${empresaId}`,
  conhecimentoPromovido: (hipoteseId: string) => `conhecimento-promovido:${hipoteseId}`,
  /** Evento derivado de outro: no máximo um por causa (reentrega/retry não duplica). */
  derivado: (tipo: string, causaEventId: string) => `${tipo}:causa:${causaEventId}`,
  /** Interação agregada: no máximo uma por empresa por dia. */
  painelConsultado: (agora: Date) => `painel-consultado:${dia(agora)}`,
  rotinaDiaria: (agora: Date) => `rotina-diaria:${dia(agora)}`,
  rotinaSemanal: (agora: Date) => `rotina-semanal:${semanaIso(agora)}`,
}

// ─── Dead letters ───────────────────────────────────────────────────────────
export type ClasseFalha = 'TEMPORARIA' | 'PERMANENTE'
export const MAX_TENTATIVAS_DLQ = 3
const ESPERAS_MS = [60_000, 10 * 60_000, 60 * 60_000] // 1 min, 10 min, 1 h

const SINAIS_TEMPORARIOS = /timeout|timed out|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|socket hang up|429|rate limit|503|502|504|temporar|unavailable|deadlock|could not serialize|too many connections|P1001|P1002|P1008|P1017|P2024|P2034/i

/** Temporária = pode dar certo ao tentar de novo. Na dúvida: permanente (sem retry infinito). */
export function classificarFalha(nome: string, mensagem: string): ClasseFalha {
  return SINAIS_TEMPORARIOS.test(`${nome} ${mensagem}`) ? 'TEMPORARIA' : 'PERMANENTE'
}

/** Quando tentar de novo; null = estado terminal (não tenta mais). */
export function proximaTentativaEm(classe: ClasseFalha, tentativasFeitas: number, agora: Date): Date | null {
  if (classe === 'PERMANENTE' || tentativasFeitas >= MAX_TENTATIVAS_DLQ) return null
  return new Date(agora.getTime() + ESPERAS_MS[Math.min(tentativasFeitas, ESPERAS_MS.length - 1)])
}

/** Remove do registro de falha o que não é necessário para diagnosticar (dados sensíveis). */
export function resumirPayloadParaFalha(payload: unknown): unknown {
  if (!payload || typeof payload !== 'object') return payload
  const permitido = new Set(['tipo', 'pipeline', 'origem', 'decisaoId', 'hipoteseId', 'perguntaId', 'conversaId', 'nivel', 'cicloId'])
  const saida: Record<string, unknown> = { _resumido: true }
  for (const [k, v] of Object.entries(payload as Record<string, unknown>)) {
    if (permitido.has(k) && (typeof v !== 'object' || v === null)) saida[k] = v
  }
  return saida
}
