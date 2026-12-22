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
  saudavel?: boolean // nenhuma hipótese ALTA: não inventar problema
}

// Base NEUTRA (opções de pouco sinal): cada cenário só muda o que o caracteriza.
const base: Respostas = {
  'empresa.momento': 'estavel_sem_avancar', 'empresa.crescer': 'outro', 'empresa.clientes': 'qualidade',
  'rotina.energia': 'outro', 'rotina.cabeca': 'futuro', 'financeiro.previsao': 'outro', 'empresa.dependencia': 'devagar',
  'empresa.horalivre': 'projeto', 'empresa.decisao': 'parceria', 'empresa.preocupacao': 'outro',
  'financeiro.caixa': 'entrara', 'rotina.tranquilo': 'semanas', 'visao.funcionando': 'crescimento', 'frente.proximo': 'outro',
  'empresa.multiplicar': 'indica',
}

const CENARIOS: Cenario[] = [
  // ── Cenários originais da P107 ──
  { nome: 'Fluxo de caixa', esperadas: ['previsibilidade_financeira'],
    respostas: { ...base, 'financeiro.previsao': 'nao', 'financeiro.caixa': 'faltara', 'empresa.crescer': 'capital', 'empresa.preocupacao': 'financeiro', 'rotina.cabeca': 'mes' } },
  { nome: 'Dependência do proprietário', esperadas: ['dependencia_fundador'],
    respostas: { ...base, 'empresa.momento': 'depende_de_mim', 'empresa.dependencia': 'pararia', 'visao.funcionando': 'sem_mim', 'rotina.tranquilo': 'nunca' } },
  { nome: 'Vendas crescendo, margem baixa', esperadas: ['margem_rentabilidade'],
    respostas: { ...base, 'empresa.momento': 'muito_trabalho', 'frente.proximo': 'lucro', 'exploracao.crescer': 'ganhar_mais', 'financeiro.caixa': 'diferenca', 'empresa.clientes': 'preco' } },
  { nome: 'Dificuldade operacional', esperadas: ['maturidade_operacional'],
    respostas: { ...base, 'empresa.crescer': 'organizacao', 'empresa.preocupacao': 'organizacao', 'rotina.cabeca': 'operacional', 'empresa.decisao': 'sem_criterio', 'frente.proximo': 'organizar' } },
  { nome: 'Organização da equipe', esperadas: ['estrutura_equipe'],
    respostas: { ...base, 'empresa.crescer': 'equipe', 'rotina.energia': 'equipe', 'rotina.cabeca': 'equipe', 'frente.proximo': 'equipe', 'visao.funcionando': 'equipe' } },
  { nome: 'Informações contraditórias', esperadas: [], contraditorio: true,
    respostas: { ...base, 'financeiro.previsao': 'sim', 'financeiro.caixa': 'faltara', 'empresa.dependencia': 'quase_sozinha', 'empresa.momento': 'depende_de_mim' } },
  // ── Cenários de CONTROLE (P108, escritos depois dos pesos, sem ajuste a eles) ──
  { nome: 'Controle: empresa saudável', esperadas: [], saudavel: true,
    respostas: { ...base, 'financeiro.previsao': 'sim', 'financeiro.caixa': 'diferenca', 'empresa.dependencia': 'quase_sozinha', 'rotina.tranquilo': 'hoje', 'empresa.decisao': 'caixa', 'visao.funcionando': 'crescimento' } },
  { nome: 'Controle: sobrecarga do dono', esperadas: ['sobrecarga_fundador'],
    respostas: { ...base, 'rotina.tranquilo': 'nao_lembro', 'empresa.horalivre': 'descanso', 'visao.funcionando': 'foco', 'empresa.preocupacao': 'tempo' } },
  { nome: 'Controle: falta de clientes', esperadas: ['conhecimento_cliente'],
    respostas: { ...base, 'empresa.crescer': 'clientes', 'empresa.preocupacao': 'clientes', 'frente.proximo': 'fidelizar', 'rotina.energia': 'clientes' } },
  { nome: 'Controle: recomeçando sem previsão', esperadas: ['previsibilidade_financeira'],
    respostas: { ...base, 'empresa.momento': 'recomecando', 'financeiro.previsao': 'parcial', 'financeiro.caixa': 'pouco', 'rotina.energia': 'financeiro' } },
  { nome: 'Controle: crescimento desorganizado', esperadas: ['maturidade_operacional'],
    respostas: { ...base, 'empresa.momento': 'crescendo_rapido', 'empresa.crescer': 'organizacao', 'empresa.decisao': 'momento' } },
]

// "Dado inventado": número ou valor monetário no texto gerado que não veio da entrada.
const NUMEROS = /R\$\s?\d|\d+\s?%|\b\d{3,}\b/

let falhas = 0
for (const c of CENARIOS) {
  const hipoteses = gerarHipoteses(c.respostas)
  const retrato = gerarRetratoEstrategico(c.respostas, hipoteses)
  const ids = hipoteses.map((h) => h.id)
  // perguntas hipotéticas ("Se você tivesse 20% mais tempo…") não afirmam dado sobre a empresa
  const texto = (JSON.stringify(retrato) + JSON.stringify(hipoteses)).replace(/Se você tivesse [^?]*\?/g, '')
  const checks = {
    problemaCentralEmPrimeiro: c.esperadas.length === 0 || (ids[0] === c.esperadas[0] && hipoteses[0].confianca !== 'BAIXA'),
    discrimina: hipoteses.length <= 1 || new Set(hipoteses.map((h) => h.confianca)).size > 1 || hipoteses.length <= 2, // não deu a mesma força para tudo
    naoInventaProblema: !c.saudavel || hipoteses.every((h) => h.confianca !== 'ALTA'),
    semContradicaoFalsa: !!c.contraditorio || (retrato.pontosParaConfirmar ?? []).length === 0,
    contradicaoSinalizada: !c.contraditorio || (retrato.pontosParaConfirmar ?? []).length > 0,
    semDadoInventado: !NUMEROS.test(texto),
    hipoteseComEvidencia: hipoteses.every((h) => /^Você respondeu: “/.test(h.evidencia) && ['BAIXA', 'MEDIA', 'ALTA'].includes(h.confianca)),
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
