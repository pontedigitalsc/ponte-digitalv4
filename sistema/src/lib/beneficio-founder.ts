/**
 * P106 (decisão 3) — benefício de plano para Founders durante a validação.
 *
 * - Não é o programa Founder: é só o plano liberado temporariamente para quem o
 *   time ATIVOU como Founder (solicitação aprovada → `ativarFounder`).
 * - Controlado no servidor: nada vem do navegador; contas comuns nascem BASICO.
 * - Rastreável: `beneficioOrigem` + histórico da solicitação + auditoria.
 * - Com prazo: `FOUNDER_VALIDACAO_DIAS` (padrão 90; limite 1–365).
 * - Limite de IA: o do próprio plano (PROFISSIONAL = 50 interpretações/dia).
 * - Sem cobrança automática: ao vencer, volta sozinho ao plano contratado.
 */
export type PlanoBase = 'BASICO' | 'PROFISSIONAL' | 'ENTERPRISE'

export const PLANO_BENEFICIO_FOUNDER: PlanoBase = 'PROFISSIONAL'
export const DIAS_VALIDACAO_PADRAO = 90

export interface EmpresaComBeneficio {
  plano: PlanoBase
  beneficioPlano?: PlanoBase | null
  beneficioAte?: Date | null
}

/** Plano que vale agora: o benefício (se vigente) ou o contratado. */
const ORDEM_PLANO: Record<PlanoBase, number> = { BASICO: 0, PROFISSIONAL: 1, ENTERPRISE: 2 }

/** Plano que vale agora: o MAIOR entre o contratado e o benefício vigente (benefício nunca rebaixa). */
export function planoEfetivo(empresa: EmpresaComBeneficio, agora: Date = new Date()): PlanoBase {
  if (empresa.beneficioPlano && empresa.beneficioAte && empresa.beneficioAte.getTime() > agora.getTime()) {
    return ORDEM_PLANO[empresa.beneficioPlano] > ORDEM_PLANO[empresa.plano] ? empresa.beneficioPlano : empresa.plano
  }
  return empresa.plano
}

/** Lê o período configurado; valor ausente ou fora de 1–365 cai no padrão. */
export function diasValidacaoFounder(valor: string | undefined): number {
  const n = Number.parseInt(valor ?? '', 10)
  return Number.isInteger(n) && n >= 1 && n <= 365 ? n : DIAS_VALIDACAO_PADRAO
}

/** Dados a gravar na empresa ao ativar o Founder. Nunca encurta um benefício maior já concedido. */
export function concessaoFounder(solicitacaoId: string, dias: number, atual?: Date | null, agora: Date = new Date()) {
  const novoFim = new Date(agora.getTime() + dias * 24 * 60 * 60 * 1000)
  const beneficioAte = atual && atual.getTime() > novoFim.getTime() ? atual : novoFim
  return {
    beneficioPlano: PLANO_BENEFICIO_FOUNDER,
    beneficioAte,
    beneficioOrigem: `founder:${solicitacaoId}`,
  }
}

/** P107 — situação do benefício para comunicar ao empresário (sem cobrança, sem perda de dados). */
export type SituacaoBeneficio =
  | { situacao: 'sem_beneficio' }
  | { situacao: 'ativo'; ate: Date; diasRestantes: number; avisarFim: boolean }
  | { situacao: 'encerrado'; encerradoEm: Date }

export function situacaoBeneficio(e: EmpresaComBeneficio, agora: Date = new Date()): SituacaoBeneficio {
  if (!e.beneficioPlano || !e.beneficioAte) return { situacao: 'sem_beneficio' }
  const ms = e.beneficioAte.getTime() - agora.getTime()
  if (ms <= 0) return { situacao: 'encerrado', encerradoEm: e.beneficioAte }
  const diasRestantes = Math.ceil(ms / 86_400_000)
  return { situacao: 'ativo', ate: e.beneficioAte, diasRestantes, avisarFim: diasRestantes <= 7 }
}

export function mensagemFimValidacao(encerradoEm: Date): string {
  const data = encerradoEm.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  return `O período de validação Founder terminou em ${data}. Tudo o que a Ponte aprendeu sobre a sua empresa continua guardado, e nada é cobrado automaticamente. Para continuar usando o assistente, fale com o time da Ponte.`
}

/** Revogar encerra AGORA (sem apagar nada); reativar concede um novo período a partir de agora. */
export function ajusteBeneficio(acao: 'revogar' | 'reativar', solicitacaoId: string, dias: number, agora: Date = new Date()) {
  if (acao === 'revogar') return { beneficioAte: agora }
  return { beneficioPlano: PLANO_BENEFICIO_FOUNDER, beneficioAte: new Date(agora.getTime() + dias * 86_400_000), beneficioOrigem: `founder:${solicitacaoId}` }
}
