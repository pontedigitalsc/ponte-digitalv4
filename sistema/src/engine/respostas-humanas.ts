/**
 * P110 — uma só tradução das respostas para a fala do empresário.
 *
 * O banco guarda o CÓDIGO da opção (`depende_de_mim`, P109): é o que os motores
 * de sinais, hipóteses e descobertas comparam. Os motores de texto (interpretações,
 * reações, perguntas vivas) foram escritos para a FRASE ("Depende muito de mim
 * para funcionar"): citam a resposta e procuram palavras nela. Eles recebem esta
 * visão humana — a mesma resposta, nas palavras da opção escolhida.
 * Resposta digitada livremente volta como veio; aplicar duas vezes não muda nada.
 */
import { FLUXOS } from './fluxos/primeira-conversa'
import { indexarRotulos, rotularResposta } from './rotulos-respostas'

let indice: ReturnType<typeof indexarRotulos> | null = null
function obterIndice() {
  indice ??= indexarRotulos(Object.values(FLUXOS).flatMap((f) => f.etapas))
  return indice
}

export function falaHumana(perguntaId: string, valor: string): string
export function falaHumana(perguntaId: string, valor: string | null | undefined): string | null | undefined
export function falaHumana(perguntaId: string, valor: string | null | undefined) {
  return valor ? rotularResposta(obterIndice(), perguntaId, valor) : valor
}

export function respostasHumanas<T extends Record<string, string | null | undefined>>(respostas: T): T {
  const saida: Record<string, string | null | undefined> = {}
  for (const [id, v] of Object.entries(respostas ?? {})) saida[id] = falaHumana(id, v)
  return saida as T
}
