// P108 — validação das respostas do diagnóstico (regras puras, sem I/O).
import type { Etapa } from './tipos'

export const LIMITE_TEXTO_LIVRE = 2000
export const LIMITE_DETALHE = 500
const SEPARADOR_DETALHE = ' — '

export type ValidacaoResposta = { ok: true; valor: string } | { ok: false; motivo: string }

/**
 * Só a pergunta PENDENTE pode ser respondida (a tela não volta perguntas):
 * impede injetar chaves arbitrárias e pular etapas. Em seleção/faixa, o valor
 * precisa ser uma opção existente; detalhe só onde a pergunta permite.
 */
export function validarResposta(
  pendente: string | null,
  perguntaId: string,
  etapa: Etapa | null,
  valorBruto: string
): ValidacaoResposta {
  if (pendente !== null && perguntaId !== pendente) return { ok: false, motivo: 'Esta não é a pergunta da vez.' }
  if (pendente === null && !etapa) return { ok: false, motivo: 'Pergunta desconhecida.' }
  const valor = valorBruto.trim()
  if (!valor) return { ok: false, motivo: 'Resposta vazia.' }
  if (!etapa || etapa.tipo === 'texto' || !etapa.opcoes?.length) {
    return valor.length <= LIMITE_TEXTO_LIVRE ? { ok: true, valor } : { ok: false, motivo: 'Resposta muito longa.' }
  }
  const [base, ...resto] = valor.split(SEPARADOR_DETALHE)
  if (!etapa.opcoes.some((o) => o.valor === base)) return { ok: false, motivo: 'Opção inválida.' }
  if (resto.length === 0) return { ok: true, valor: base }
  const detalhe = resto.join(SEPARADOR_DETALHE).trim()
  if (!(etapa as Etapa & { permiteDetalhe?: boolean }).permiteDetalhe) return { ok: false, motivo: 'Esta pergunta não aceita detalhe.' }
  if (detalhe.length > LIMITE_DETALHE) return { ok: false, motivo: 'Detalhe muito longo.' }
  return { ok: true, valor: `${base}${SEPARADOR_DETALHE}${detalhe}` }
}
