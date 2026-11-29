// P107-C — regras puras da persistência das respostas da IA (testáveis, sem I/O).

export type EstadoInteracao = 'INICIADA' | 'CONCLUIDA' | 'INTERROMPIDA' | 'FALHA_PROVEDOR' | 'VAZIA'

export const VERSAO_PROMPT_ASSISTENTE = 'assistente-p107-v1'
export const RETENCAO_DIAS = 365
export const LIMITE_MENSAGEM = 4000
export const LIMITE_RESPOSTA = 20000
/** INICIADA há mais que isto = geração/persistência que não terminou (visível em auditoria). */
export const MINUTOS_PARA_ORFA = 10

export interface SinaisGeracao {
  abriuStream: boolean // o provedor respondeu ao handshake
  recebeuTexto: boolean // chegou pelo menos um trecho de texto
  erroNoMeio: boolean // o stream quebrou depois de começar
  cancelado: boolean // o empresário fechou/cancelou antes do fim
}

/**
 * Resposta incompleta NUNCA é registrada como concluída.
 * A ordem importa: cancelamento e quebra vencem "recebeu texto".
 */
export function estadoFinal(s: SinaisGeracao): Exclude<EstadoInteracao, 'INICIADA'> {
  if (s.cancelado) return 'INTERROMPIDA'
  if (!s.abriuStream) return 'FALHA_PROVEDOR'
  if (s.erroNoMeio) return s.recebeuTexto ? 'INTERROMPIDA' : 'FALHA_PROVEDOR'
  if (!s.recebeuTexto) return 'VAZIA'
  return 'CONCLUIDA'
}

/** Só estes estados contam como resposta íntegra para o Livro de Decisões. */
export function respostaIntegra(estado: string): boolean {
  return estado === 'CONCLUIDA'
}

export function expiracao(agora: Date, dias = RETENCAO_DIAS): Date {
  return new Date(agora.getTime() + dias * 86_400_000)
}

/** Operação vinda do navegador: só aceita formato UUID; senão o servidor gera. */
export function operacaoValida(valor: string | null | undefined): string | null {
  return valor && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor) ? valor.toLowerCase() : null
}

/** Proveniência mínima: QUAIS informações da empresa entraram no prompt (nomes, nunca valores). */
export function referenciasDoContexto(contexto: Record<string, unknown> | null | undefined, extras: Record<string, unknown> = {}) {
  const campos = contexto
    ? Object.entries(contexto).filter(([, v]) => v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0)).map(([k]) => k).sort()
    : []
  return { camposDoContexto: campos, ...extras }
}
