/**
 * P105 / UX1 — o backend guarda códigos estáveis (`depende_de_mim`, `mes`);
 * o empresário deve ler o rótulo humano da opção que escolheu.
 * Sem dependências (testável com node --test).
 */

export interface OpcaoRotulada {
  valor: string
  rotulo: string
}

export interface EtapaComOpcoes {
  id: string
  opcoes?: OpcaoRotulada[]
}

/** Índice perguntaId → (valor → rótulo) a partir das etapas dos fluxos. */
export function indexarRotulos(etapas: EtapaComOpcoes[]): Map<string, Map<string, string>> {
  const indice = new Map<string, Map<string, string>>()
  for (const etapa of etapas) {
    if (!etapa.opcoes?.length) continue
    const mapa = indice.get(etapa.id) ?? new Map<string, string>()
    for (const o of etapa.opcoes) mapa.set(o.valor, o.rotulo)
    indice.set(etapa.id, mapa)
  }
  return indice
}

/**
 * Traduz a resposta para texto humano. Resposta livre (texto digitado) volta
 * como veio. Múltipla escolha gravada como "a,b" vira "Rótulo A; Rótulo B"
 * quando TODAS as partes são códigos conhecidos.
 */
export function rotularResposta(
  indice: Map<string, Map<string, string>>,
  perguntaId: string,
  valor: string,
): string {
  const mapa = indice.get(perguntaId)
  if (!mapa) return valor
  const direto = mapa.get(valor)
  if (direto) return direto
  // P109 — "código — detalhe": o rótulo da opção + o detalhe digitado;
  // em "outro — texto", só o texto (são as palavras do próprio empresário).
  const sep = valor.indexOf(' — ')
  if (sep > 0) {
    const base = valor.slice(0, sep).trim()
    const detalhe = valor.slice(sep + 3).trim()
    if (base === 'outro' && detalhe) return detalhe
    const rotulo = mapa.get(base)
    if (rotulo) return detalhe ? `${rotulo} — ${detalhe}` : rotulo
  }
  if (valor.includes(',')) {
    const partes = valor.split(',').map((p) => p.trim()).filter(Boolean)
    if (partes.length > 1 && partes.every((p) => mapa.has(p))) {
      return partes.map((p) => mapa.get(p)!).join('; ')
    }
  }
  return valor
}
