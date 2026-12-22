/**
 * P108 — Livro de Decisões (ADR-039): transições puras, sem I/O.
 * Recomendação → Decisão (humana) → Ação (execução) → Resultado → Feedback.
 * Uma recomendação não é decisão; uma decisão não é ação; ação não é resultado.
 */
export type Decisao = 'ACEITA' | 'ADAPTADA' | 'RECUSADA'
export type StatusAcao = 'PENDENTE' | 'EM_ANDAMENTO' | 'CONCLUIDA' | 'ABANDONADA'
export type Etapa = 'RECOMENDADA' | 'DECIDIDA' | 'EM_EXECUCAO' | 'EXECUTADA' | 'RECUSADA' | 'ABANDONADA'

export interface EstadoAcao { decisao: Decisao | null; status: StatusAcao }

/** Onde a ação está no Livro (o que o empresário fez com a recomendação). */
export function etapaNoLivro(a: EstadoAcao): Etapa {
  if (a.decisao === 'RECUSADA') return 'RECUSADA'
  if (a.status === 'ABANDONADA') return 'ABANDONADA'
  if (a.status === 'CONCLUIDA') return 'EXECUTADA'
  if (a.status === 'EM_ANDAMENTO') return 'EM_EXECUCAO'
  return a.decisao ? 'DECIDIDA' : 'RECOMENDADA'
}

export type Veredito = { ok: true; decisaoImplicita?: Decisao } | { ok: false; motivo: string }

/** Decidir só uma vez, e só antes de executar. */
export function podeDecidir(a: EstadoAcao): Veredito {
  if (a.decisao) return { ok: false, motivo: 'Esta recomendação já foi decidida.' }
  if (a.status !== 'PENDENTE') return { ok: false, motivo: 'A execução já começou.' }
  return { ok: true }
}

/**
 * Mudar a execução. Recusada não executa. Começar a executar sem ter decidido
 * registra a decisão como ACEITA (o ato de executar é a decisão), sinalizado.
 */
export function podeMudarExecucao(a: EstadoAcao, novo: StatusAcao): Veredito {
  if (a.decisao === 'RECUSADA' && (novo === 'EM_ANDAMENTO' || novo === 'CONCLUIDA')) {
    return { ok: false, motivo: 'Esta recomendação foi recusada; para executá-la, registre uma nova decisão.' }
  }
  if (!a.decisao && (novo === 'EM_ANDAMENTO' || novo === 'CONCLUIDA')) return { ok: true, decisaoImplicita: 'ACEITA' }
  return { ok: true }
}

/** Resultado relatado pelo empresário = CONFIRMADA; inferido pelo sistema = SUGERIDA. */
export function atribuicaoDoResultado(relatadoPeloEmpresario: boolean): 'CONFIRMADA' | 'SUGERIDA' {
  return relatadoPeloEmpresario ? 'CONFIRMADA' : 'SUGERIDA'
}
