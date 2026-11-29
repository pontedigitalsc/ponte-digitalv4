import { prismaSeguro as prisma } from '@/lib/prisma-tenant-safe'
import {
  CHAVES_CONTEXTO, MAPA_DIAGNOSTICO, decidirGravacao, desatualizado, valorAceito,
  type AtributoAtual, type ChaveContexto, type Origem,
} from '@/lib/contexto-empresa-regras'

export interface NovoAtributo {
  chave: ChaveContexto
  valor: string | null
  origem: Origem
  fonteTipo: 'diagnostico' | 'solicitacao_founder' | 'tela' | 'assistente'
  fonteId?: string | null
  confianca?: number | null
  registradoPorId?: string | null
  confirmar?: boolean
}

export type ResultadoGravacao = 'gravado' | 'substituido' | 'ignorado' | 'contradicao' | 'invalido'

/**
 * P107-D — grava com histórico. A troca do valor ATUAL acontece numa transação;
 * o índice único parcial (empresaId, chave) WHERE ATUAL impede dois atuais
 * mesmo com gravações concorrentes.
 */
export async function registrarAtributo(empresaId: string, n: NovoAtributo): Promise<ResultadoGravacao> {
  if (!valorAceito(n.chave, n.valor)) return 'invalido'
  return prisma.$transaction(async (tx) => {
    const atual = await tx.contextoEmpresa.findFirst({ where: { empresaId, chave: n.chave, situacao: 'ATUAL' } })
    const decisao = decidirGravacao(
      atual ? { valor: atual.valor, origem: atual.origem as Origem, confirmadoEm: atual.confirmadoEm, registradoEm: atual.registradoEm } : null,
      { valor: n.valor, origem: n.origem }
    )
    const dados = {
      empresaId, chave: n.chave, valor: n.valor, origem: n.origem, fonteTipo: n.fonteTipo, fonteId: n.fonteId ?? null,
      confianca: n.origem === 'INFERIDO' ? (n.confianca ?? null) : null,
      confirmadoEm: n.confirmar ? new Date() : null, registradoPorId: n.registradoPorId ?? null,
    }
    if (decisao.acao === 'ignorar') {
      // confirmar um valor igual registra a confirmação (sem nova linha)
      if (n.confirmar && atual && atual.valor === n.valor) {
        await tx.contextoEmpresa.updateMany({ where: { id: atual.id, empresaId }, data: { confirmadoEm: new Date() } })
      }
      return 'ignorado'
    }
    if (decisao.acao === 'contradicao') {
      await tx.contextoEmpresa.create({ data: { ...dados, situacao: 'CONTESTADO' } })
      return 'contradicao'
    }
    if (atual) {
      await tx.contextoEmpresa.updateMany({ where: { id: atual.id, empresaId }, data: { situacao: 'SUBSTITUIDO', substituidoEm: new Date() } })
    }
    // declaração resolve contradições pendentes da chave
    if (n.origem === 'DECLARADO') {
      await tx.contextoEmpresa.updateMany({ where: { empresaId, chave: n.chave, situacao: 'CONTESTADO' }, data: { situacao: 'SUBSTITUIDO', substituidoEm: new Date() } })
    }
    await tx.contextoEmpresa.create({ data: { ...dados, situacao: 'ATUAL' } })
    return atual ? 'substituido' : 'gravado'
  })
}

export interface VisaoAtributo extends AtributoAtual {
  chave: ChaveContexto
  rotulo: string
  grupo: string
  fonteTipo: string
  desatualizado: boolean
  contestado: boolean
}

/** Contexto atual da empresa, com origem e alertas (desatualizado, contestado). */
export async function obterContexto(empresaId: string, agora = new Date()): Promise<VisaoAtributo[]> {
  const linhas = await prisma.contextoEmpresa.findMany({
    where: { empresaId, situacao: { in: ['ATUAL', 'CONTESTADO'] } },
    orderBy: { registradoEm: 'asc' },
  })
  const contestadas = new Set(linhas.filter((l) => l.situacao === 'CONTESTADO').map((l) => l.chave))
  return linhas
    .filter((l) => l.situacao === 'ATUAL' && l.chave in CHAVES_CONTEXTO)
    .map((l) => {
      const chave = l.chave as ChaveContexto
      const a: AtributoAtual = { valor: l.valor, origem: l.origem as Origem, confirmadoEm: l.confirmadoEm, registradoEm: l.registradoEm }
      return {
        ...a, chave, rotulo: CHAVES_CONTEXTO[chave].rotulo, grupo: CHAVES_CONTEXTO[chave].grupo, fonteTipo: l.fonteTipo,
        desatualizado: desatualizado(chave, a, agora), contestado: contestadas.has(chave),
      }
    })
}

/** Reaproveita respostas do diagnóstico (rótulo escolhido = declarado pelo empresário). */
export async function importarDoDiagnostico(empresaId: string, rotulosPorPergunta: Record<string, string | null | undefined>, conversaRef: string) {
  for (const [pergunta, chave] of Object.entries(MAPA_DIAGNOSTICO)) {
    const rotulo = rotulosPorPergunta[pergunta]
    if (!chave || !rotulo) continue
    await registrarAtributo(empresaId, { chave, valor: rotulo.slice(0, 300), origem: 'DECLARADO', fonteTipo: 'diagnostico', fonteId: conversaRef })
  }
}

/** Formulário Founder: o próprio empresário digitou, mas em outro cadastro → IMPORTADO. */
export async function importarDaSolicitacaoFounder(empresaId: string, s: { id: string; segmento?: string | null; cidadeRegiao?: string | null; oQueEmpresaFaz?: string | null }) {
  const pares: [ChaveContexto, string | null | undefined][] = [
    ['nicho', s.segmento], // texto livre do formulário; a lista controlada de segmento não é inferida
    ['regiaoTexto', s.cidadeRegiao],
    ['atividadePrincipal', s.oQueEmpresaFaz],
  ]
  for (const [chave, valor] of pares) {
    if (!valor?.trim()) continue
    await registrarAtributo(empresaId, { chave, valor: valor.trim().slice(0, 300), origem: 'IMPORTADO', fonteTipo: 'solicitacao_founder', fonteId: s.id })
  }
}
