/**
 * P107-D — contexto empresarial estruturado (regras puras, sem I/O).
 *
 * Um atributo por linha, com proveniência. Princípios:
 *  - Nada é obrigatório. Sem linha = nunca perguntado; valor null + DESCONHECIDO =
 *    perguntado e a pessoa não sabe/não quis informar (também é informação).
 *  - Origem: DECLARADO (o empresário disse), IMPORTADO (veio de outro cadastro
 *    dele, ex. formulário Founder), INFERIDO (o sistema deduziu). Confirmado = ele
 *    confirmou o valor. Desatualizado = passou do prazo de revisão da chave.
 *  - Inferido NUNCA sobrescreve declarado/confirmado; divergência vira CONTRADIÇÃO
 *    (motivo legítimo para perguntar), não troca silenciosa.
 *  - Porte legal (MEI/ME/EPP) ≠ porte operacional (faixa de colaboradores).
 *  - Região/segmento não autorizam conclusões estatísticas: são contexto, não amostra.
 */
export type Origem = 'DECLARADO' | 'IMPORTADO' | 'INFERIDO'
export type GrupoContexto = 'identidade' | 'porte' | 'regiao' | 'operacao'

export interface DefinicaoChave {
  grupo: GrupoContexto
  rotulo: string
  valores?: readonly string[] // lista controlada (permite agregação futura)
  revisarEmDias: number
  pergunta?: string // como perguntar, quando valer a interrupção
}

export const CHAVES_CONTEXTO = {
  atividadePrincipal: { grupo: 'identidade', rotulo: 'Atividade principal', revisarEmDias: 730, pergunta: 'Em uma frase: o que a sua empresa faz?' },
  segmento: { grupo: 'identidade', rotulo: 'Segmento', revisarEmDias: 730, valores: ['comercio', 'servicos', 'industria', 'agro', 'outro'], pergunta: 'Sua empresa é principalmente de comércio, serviços ou indústria?' },
  nicho: { grupo: 'identidade', rotulo: 'Nicho', revisarEmDias: 730, pergunta: 'Dentro do seu ramo, qual é o seu nicho? (ex.: serralheria, clínica estética, contabilidade)' },
  subnicho: { grupo: 'identidade', rotulo: 'Subnicho', revisarEmDias: 730 },
  modeloNegocio: { grupo: 'identidade', rotulo: 'Modelo de negócio', revisarEmDias: 730, valores: ['venda_avulsa', 'recorrencia', 'projeto', 'revenda', 'misto'], pergunta: 'Você vende mais por pedido avulso, por contrato recorrente ou por projeto?' },
  porteLegal: { grupo: 'porte', rotulo: 'Porte legal', revisarEmDias: 365, valores: ['MEI', 'ME', 'EPP', 'DEMAIS'] },
  faixaColaboradores: { grupo: 'porte', rotulo: 'Pessoas na operação', revisarEmDias: 365, valores: ['so_o_dono', '2_a_5', '6_a_20', '21_a_50', 'mais_de_50'], pergunta: 'Quantas pessoas trabalham na empresa, contando você?' },
  faixaFaturamento: { grupo: 'porte', rotulo: 'Faixa de faturamento', revisarEmDias: 365 }, // só quando informada e necessária
  estagioMaturidade: { grupo: 'porte', rotulo: 'Estágio', revisarEmDias: 365, valores: ['inicio', 'estruturando', 'estavel', 'expandindo'] },
  pais: { grupo: 'regiao', rotulo: 'País', revisarEmDias: 1825 },
  estado: { grupo: 'regiao', rotulo: 'Estado (UF)', revisarEmDias: 1825 },
  municipio: { grupo: 'regiao', rotulo: 'Município', revisarEmDias: 1825 },
  regiaoTexto: { grupo: 'regiao', rotulo: 'Região (como informada)', revisarEmDias: 1825 },
  areaAtuacao: { grupo: 'regiao', rotulo: 'Área de atuação', revisarEmDias: 730, valores: ['bairro', 'cidade', 'estado', 'nacional', 'online'] },
  tipoCliente: { grupo: 'operacao', rotulo: 'Tipo de cliente', revisarEmDias: 365, valores: ['pessoa_fisica', 'empresas', 'ambos', 'governo'], pergunta: 'Você vende mais para pessoas ou para empresas?' },
  dependenciaDoDono: { grupo: 'operacao', rotulo: 'Dependência do dono', revisarEmDias: 180 },
  previsibilidadeReceita: { grupo: 'operacao', rotulo: 'Previsibilidade da receita', revisarEmDias: 180 },
  principalDificuldade: { grupo: 'operacao', rotulo: 'O que segura a empresa', revisarEmDias: 180 },
  objetivoAtual: { grupo: 'operacao', rotulo: 'Objetivo dos próximos 6 meses', revisarEmDias: 180 },
  clienteDesejado: { grupo: 'operacao', rotulo: 'Cliente que quer multiplicar', revisarEmDias: 365 },
} as const satisfies Record<string, DefinicaoChave>

export type ChaveContexto = keyof typeof CHAVES_CONTEXTO

export function chaveValida(c: string): c is ChaveContexto {
  return Object.prototype.hasOwnProperty.call(CHAVES_CONTEXTO, c)
}

export function valorAceito(chave: ChaveContexto, valor: string | null): boolean {
  if (valor === null) return true // desconhecido explícito
  const def: DefinicaoChave = CHAVES_CONTEXTO[chave]
  if (def.valores) return def.valores.includes(valor)
  return valor.trim().length > 0 && valor.length <= 300
}

export interface AtributoAtual {
  valor: string | null
  origem: Origem
  confirmadoEm: Date | null
  registradoEm: Date
}

export type Decisao =
  | { acao: 'gravar'; substitui: boolean }
  | { acao: 'ignorar'; motivo: 'igual' | 'inferido_nao_sobrepoe' }
  | { acao: 'contradicao' } // inferido diverge do declarado: registrar e perguntar, não trocar

const forte = (a: AtributoAtual) => a.origem === 'DECLARADO' || a.confirmadoEm !== null

export function decidirGravacao(atual: AtributoAtual | null, novo: { valor: string | null; origem: Origem }): Decisao {
  if (!atual) return { acao: 'gravar', substitui: false }
  if (atual.valor === novo.valor && (novo.origem !== 'DECLARADO' || atual.origem === 'DECLARADO')) return { acao: 'ignorar', motivo: 'igual' }
  if (novo.origem === 'INFERIDO' && forte(atual)) {
    return atual.valor === novo.valor ? { acao: 'ignorar', motivo: 'igual' } : { acao: 'contradicao' }
  }
  if (novo.origem === 'IMPORTADO' && atual.origem === 'DECLARADO') return { acao: 'ignorar', motivo: 'inferido_nao_sobrepoe' }
  return { acao: 'gravar', substitui: true }
}

export function desatualizado(chave: ChaveContexto, a: AtributoAtual, agora: Date): boolean {
  const base = a.confirmadoEm ?? a.registradoEm
  return agora.getTime() - base.getTime() > CHAVES_CONTEXTO[chave].revisarEmDias * 86_400_000
}

/**
 * Coleta progressiva: no máximo UMA pergunta, só se a chave importa para o que
 * está sendo decidido agora (`relevantes`) E está ausente, contestada ou vencida.
 * Desconhecido explícito não é perguntado de novo antes do prazo de revisão.
 */
export function proximaPergunta(
  relevantes: ChaveContexto[],
  atuais: Partial<Record<ChaveContexto, AtributoAtual & { contestado?: boolean }>>,
  agora: Date
): { chave: ChaveContexto; pergunta: string; motivo: 'ausente' | 'contradicao' | 'desatualizado' } | null {
  for (const chave of relevantes) {
    const def: DefinicaoChave = CHAVES_CONTEXTO[chave]
    if (!def.pergunta) continue
    const a = atuais[chave]
    if (!a) return { chave, pergunta: def.pergunta, motivo: 'ausente' }
    if (a.contestado) return { chave, pergunta: def.pergunta, motivo: 'contradicao' }
    if (desatualizado(chave, a, agora)) return { chave, pergunta: def.pergunta, motivo: 'desatualizado' }
  }
  return null
}

/**
 * Reaproveita o diagnóstico (não pergunta de novo o que já sabemos).
 * Guarda o rótulo da opção escolhida como DECLARADO, com a pergunta como fonte.
 */
export const MAPA_DIAGNOSTICO: Partial<Record<string, ChaveContexto>> = {
  'empresa.dependencia': 'dependenciaDoDono',
  'financeiro.previsao': 'previsibilidadeReceita',
  'empresa.crescer': 'principalDificuldade',
  'frente.proximo': 'objetivoAtual',
  'empresa.multiplicar': 'clienteDesejado',
}
