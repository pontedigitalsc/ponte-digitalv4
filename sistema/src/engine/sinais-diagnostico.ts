/**
 * P108 — sinais do diagnóstico por OPÇÃO escolhida (regras puras, sem I/O).
 *
 * Causa raiz da baixa qualidade: o motor procurava frases em texto livre
 * ("depende de mim", "falta", "sim"), mas o diagnóstico grava códigos de opção
 * ("depende_de_mim", "faltara"). Quase nada era reconhecido e tudo saía BAIXA.
 * Pior: "sim, sei com números" AUMENTAVA "o próximo mês é uma aposta".
 *
 * Cada opção soma ou subtrai pontos para cada hipótese. Uma hipótese só aparece
 * com sinal suficiente; sem sinal, nada é afirmado (sem dado inventado).
 */
export type IdHipotese =
  | 'dependencia_fundador'
  | 'previsibilidade_financeira'
  | 'maturidade_operacional'
  | 'conhecimento_cliente'
  | 'sobrecarga_fundador'
  | 'estrutura_equipe'
  | 'margem_rentabilidade'

type Pesos = Partial<Record<string, Partial<Record<string, number>>>>

export const PESOS: Record<IdHipotese, Pesos> = {
  dependencia_fundador: {
    'empresa.momento': { depende_de_mim: 3, crescendo_rapido: 1 },
    'empresa.dependencia': { pararia: 3, estancaria: 3, sofreria: 2, devagar: 1, quase_sozinha: -3 },
    'empresa.crescer': { tempo: 2 },
    'rotina.energia': { operacao: 1 },
    'visao.funcionando': { sem_mim: 2, equipe: 1 },
    'empresa.preocupacao': { tempo: 1 },
  },
  previsibilidade_financeira: {
    'financeiro.previsao': { nao: 3, parcial: 2, sim: -3 },
    'financeiro.caixa': { faltara: 3, pouco: 2, entrou: 1, diferenca: -1 },
    'empresa.crescer': { capital: 2 },
    'rotina.cabeca': { mes: 2 },
    'rotina.energia': { financeiro: 2 },
    'empresa.preocupacao': { financeiro: 2 },
    'visao.funcionando': { previsivel: 1 },
  },
  maturidade_operacional: {
    'empresa.decisao': { sem_criterio: 3, instinto: 2, momento: 2, caixa: -1 },
    'empresa.crescer': { organizacao: 3 },
    'empresa.preocupacao': { organizacao: 2 },
    'rotina.cabeca': { operacional: 2 },
    'empresa.momento': { crescendo_rapido: 2, muito_trabalho: 1 },
    'frente.proximo': { organizar: 2 },
    'financeiro.caixa': { pouco: 1 },
  },
  conhecimento_cliente: {
    'empresa.crescer': { clientes: 3 },
    'empresa.preocupacao': { clientes: 2 },
    'frente.proximo': { fidelizar: 3 },
    'rotina.energia': { clientes: 1 },
    'empresa.horalivre': { clientes: 1 },
  },
  sobrecarga_fundador: {
    'rotina.tranquilo': { nunca: 3, nao_lembro: 3, meses: 2, hoje: -3 },
    'rotina.energia': { operacao: 2, decisoes: 1 },
    'empresa.horalivre': { descanso: 2 },
    'empresa.crescer': { tempo: 2 },
    'empresa.preocupacao': { tempo: 2 },
    'visao.funcionando': { foco: 2 },
    'empresa.momento': { muito_trabalho: 2 },
    'exploracao.crescer': { trabalhar_menos: 2 },
  },
  estrutura_equipe: {
    'empresa.crescer': { equipe: 3 },
    'rotina.cabeca': { equipe: 3 },
    'frente.proximo': { equipe: 3 },
    'rotina.energia': { equipe: 2 },
    'visao.funcionando': { equipe: 2 },
    'empresa.preocupacao': { equipe: 2 },
    'empresa.horalivre': { equipe: 1 },
  },
  margem_rentabilidade: {
    'frente.proximo': { lucro: 3 },
    'exploracao.crescer': { ganhar_mais: 3 },
    'empresa.momento': { muito_trabalho: 2, crescendo_rapido: 1 },
    'financeiro.caixa': { diferenca: 2 },
    'empresa.clientes': { preco: 1 },
    'empresa.multiplicar': { faturamento: 1 },
  },
}

/** Mínimo de pontos para afirmar a hipótese; e faixas de força. */
export const MINIMO_PARA_HIPOTESE = 3
export function forcaPorPontos(p: number): 1 | 2 | 3 {
  if (p >= 7) return 3
  if (p >= 5) return 2
  return 1
}

/** Código da opção (antes do " — detalhe"). */
export function codigo(valor: string | null | undefined): string | null {
  if (!valor) return null
  return valor.split(' — ')[0].trim() || null
}

export interface Pontuacao {
  pontos: number
  /** respostas que mais sustentaram a hipótese (perguntaId), da mais forte à mais fraca */
  evidencias: string[]
}

export function pontuar(id: IdHipotese, respostas: Record<string, string | null>): Pontuacao {
  let pontos = 0
  const contrib: [string, number][] = []
  for (const [pergunta, opcoes] of Object.entries(PESOS[id])) {
    const c = codigo(respostas[pergunta])
    const peso = c ? opcoes?.[c] : undefined
    if (peso) {
      pontos += peso
      if (peso > 0) contrib.push([pergunta, peso])
    }
  }
  contrib.sort((a, b) => b[1] - a[1])
  return { pontos, evidencias: contrib.map(([p]) => p) }
}

/** Há respostas por opção? (conversas antigas em texto livre seguem a regra anterior) */
export function respondeuPorOpcoes(respostas: Record<string, string | null>): boolean {
  return Object.entries(PESOS).some(([, pesos]) =>
    Object.entries(pesos).some(([pergunta, opcoes]) => {
      const c = codigo(respostas[pergunta])
      return !!c && !!opcoes && c in opcoes
    })
  )
}

// ─── Contradições: respostas que não combinam merecem confirmação, não conclusão ───
export interface Contradicao {
  perguntas: [string, string]
  texto: string
  pergunta: string
}

const REGRAS_CONTRADICAO: { a: [string, string]; b: [string, string]; texto: string; pergunta: string }[] = [
  {
    a: ['financeiro.previsao', 'sim'], b: ['financeiro.caixa', 'faltara'],
    texto: 'Você disse que sabe com números o que vai entrar, mas o que vê primeiro no caixa é o que pode faltar.',
    pergunta: 'O número do próximo mês existe, mas ainda não traz tranquilidade — ou ele é mais estimativa do que certeza?',
  },
  {
    a: ['financeiro.previsao', 'sim'], b: ['financeiro.caixa', 'pouco'],
    texto: 'Você disse que sabe com números o que vai entrar, mas também que olha pouco o caixa.',
    pergunta: 'De onde vem a sua previsão do mês: de um registro ou da sua experiência?',
  },
  {
    a: ['empresa.decisao', 'caixa'], b: ['financeiro.caixa', 'pouco'],
    texto: 'Você só investe se o caixa deixar, mas disse que olha pouco o caixa.',
    pergunta: 'Na última vez que decidiu investir, como você soube que o caixa deixava?',
  },
  {
    a: ['empresa.dependencia', 'quase_sozinha'], b: ['empresa.momento', 'depende_de_mim'],
    texto: 'Você escolheu que a empresa depende muito de você, mas também que ela andaria quase sozinha na sua ausência.',
    pergunta: 'O que exatamente depende de você: o dia a dia ou as decisões maiores?',
  },
  {
    a: ['empresa.dependencia', 'quase_sozinha'], b: ['empresa.crescer', 'tempo'],
    texto: 'Você disse que virou o gargalo da empresa, mas também que ela andaria quase sozinha sem você.',
    pergunta: 'Onde você sente que é o gargalo, se a operação anda sem você?',
  },
  {
    a: ['rotina.tranquilo', 'hoje'], b: ['empresa.momento', 'muito_trabalho'],
    texto: 'Você terminou um dia tranquilo recentemente, mas disse que a empresa dá mais trabalho do que retorno.',
    pergunta: 'O peso está no trabalho em si ou no retorno que ele traz?',
  },
]

export function detectarContradicoes(respostas: Record<string, string | null>): Contradicao[] {
  return REGRAS_CONTRADICAO
    .filter(({ a, b }) => codigo(respostas[a[0]]) === a[1] && codigo(respostas[b[0]]) === b[1])
    .map(({ a, b, texto, pergunta }) => ({ perguntas: [a[0], b[0]], texto, pergunta }))
}
