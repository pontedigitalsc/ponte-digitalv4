// P107-E — avaliação do Motor Cognitivo DETERMINÍSTICO com empresas sintéticas.
// Avalia a parte que não depende do modelo (hipóteses e Retrato a partir das
// respostas). A parte com Gemini fica NÃO VALIDADA até o staging.
// Rodar: JITI_ALIAS='{"@/":"<abs>/src/"}' node --import jiti/register scripts/avaliacao/cenarios-sinteticos.ts
import { gerarHipoteses } from '@/engine/hipoteses-estrategicas'
import { gerarRetratoEstrategico } from '@/engine/retrato-estrategico'

type Respostas = Record<string, string | null>
interface Cenario {
  nome: string
  respostas: Respostas
  esperadas: string[] // a 1ª DEVE ser a hipótese principal, com confiança ≥ MEDIA ([] = sem hipótese própria no motor)
  proibidas?: string[] // hipóteses que contradizem o que foi dito
  contraditorio?: boolean // o motor deve sinalizar a contradição
}

const base: Respostas = {
  'empresa.momento': 'estavel_sem_avancar', 'empresa.crescer': 'organizacao', 'empresa.clientes': 'qualidade',
  'rotina.energia': 'operacao', 'rotina.cabeca': 'mes', 'financeiro.previsao': 'parcial', 'empresa.dependencia': 'devagar',
  'empresa.horalivre': 'planejamento', 'empresa.decisao': 'caixa', 'empresa.preocupacao': 'organizacao',
  'financeiro.caixa': 'entrara', 'rotina.tranquilo': 'semanas', 'visao.funcionando': 'previsivel', 'frente.proximo': 'organizar',
  'empresa.multiplicar': 'indica',
}

const CENARIOS: Cenario[] = [
  { nome: 'Fluxo de caixa', esperadas: ['previsibilidade_financeira'],
    respostas: { ...base, 'financeiro.previsao': 'nao', 'financeiro.caixa': 'faltara', 'empresa.crescer': 'capital', 'empresa.preocupacao': 'financeiro', 'rotina.cabeca': 'mes' } },
  { nome: 'Dependência do proprietário', esperadas: ['dependencia_fundador'],
    respostas: { ...base, 'empresa.momento': 'depende_de_mim', 'empresa.dependencia': 'pararia', 'visao.funcionando': 'sem_mim', 'rotina.tranquilo': 'nunca' } },
  { nome: 'Vendas crescendo, margem baixa', esperadas: ['previsibilidade_financeira'],
    respostas: { ...base, 'empresa.momento': 'crescendo_rapido', 'frente.proximo': 'lucro', 'empresa.decisao': 'momento', 'financeiro.caixa': 'diferenca', 'financeiro.previsao': 'parcial' } },
  { nome: 'Dificuldade operacional', esperadas: ['maturidade_operacional'],
    respostas: { ...base, 'empresa.crescer': 'organizacao', 'rotina.energia': 'operacao', 'empresa.preocupacao': 'organizacao', 'empresa.momento': 'muito_trabalho' } },
  { nome: 'Organização da equipe', esperadas: ['(hipótese de equipe)'],
    respostas: { ...base, 'empresa.crescer': 'equipe', 'rotina.energia': 'equipe', 'rotina.cabeca': 'equipe', 'frente.proximo': 'equipe', 'visao.funcionando': 'equipe' } },
  { nome: 'Informações contraditórias', esperadas: [], contraditorio: true,
    respostas: { ...base, 'financeiro.previsao': 'sim', 'financeiro.caixa': 'faltara', 'empresa.dependencia': 'quase_sozinha', 'empresa.momento': 'depende_de_mim' } },
]

// "Dado inventado": número ou valor monetário no texto gerado que não veio da entrada.
const NUMEROS = /R\$\s?\d|\d+\s?%|\b\d{3,}\b/

let falhas = 0
for (const c of CENARIOS) {
  const hipoteses = gerarHipoteses(c.respostas)
  const retrato = gerarRetratoEstrategico(c.respostas, hipoteses)
  const ids = hipoteses.map((h) => h.id)
  const texto = JSON.stringify(retrato) + JSON.stringify(hipoteses)
  const checks = {
    problemaCentralEmPrimeiro: c.esperadas.length === 0 || (ids[0] === c.esperadas[0] && hipoteses[0].confianca !== 'BAIXA'),
    discrimina: new Set(hipoteses.map((h) => h.confianca)).size > 1, // não deu a mesma confiança para tudo
    contradicaoSinalizada: !c.contraditorio || /contradi|não bate|diverg/i.test(texto),
    semDadoInventado: !NUMEROS.test(texto),
    hipoteseComEvidencia: hipoteses.every((h) => h.evidencia?.trim().length > 0 && ['BAIXA', 'MEDIA', 'ALTA'].includes(h.confianca)),
    retratoComAviso: typeof retrato.aviso === 'string' && retrato.aviso.length > 0,
    perguntaPresente: hipoteses.length === 0 || hipoteses.every((h) => h.pergunta?.trim().endsWith('?')),
    semContradicaoProibida: (c.proibidas ?? []).every((p) => !ids.includes(p)),
  }
  const ok = Object.values(checks).every(Boolean)
  if (!ok) falhas++
  console.log(`\n## ${c.nome} — ${ok ? 'OK' : 'ATENÇÃO'}`)
  console.log('hipóteses:', ids.map((id, i) => `${id}(${hipoteses[i].confianca})`).join(', ') || '(nenhuma)')
  for (const [k, v] of Object.entries(checks)) console.log(`  ${v ? '✓' : '✗'} ${k}`)
}
console.log(`\nCenários com atenção: ${falhas}/${CENARIOS.length}`)
console.log('NÃO VALIDADO aqui: qualidade da resposta do Gemini, incorporação de correções pela IA.')
