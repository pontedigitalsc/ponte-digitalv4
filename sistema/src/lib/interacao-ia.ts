import { prismaSeguro as prisma } from '@/lib/prisma-tenant-safe'
import { createLogger } from '@/lib/logger'
import {
  expiracao, LIMITE_MENSAGEM, LIMITE_RESPOSTA, type EstadoInteracao,
} from '@/lib/interacao-ia-regras'

const log = createLogger('lib', 'interacao-ia')

export interface InicioInteracao {
  empresaId: string
  usuarioId: string
  operacaoId: string
  sessaoId?: string | null
  mensagemUsuario: string
  provedor: string
  modelo?: string | null
  versaoPrompt: string
  referencias?: Record<string, unknown>
}

export type ResultadoInicio =
  | { tipo: 'nova'; id: string }
  | { tipo: 'repetida_concluida'; resposta: string } // mesma operação já concluída: devolve sem chamar o modelo
  | { tipo: 'em_andamento' } // mesma operação ainda gerando
  | { tipo: 'sem_persistencia' } // banco falhou: segue atendendo, mas registra o erro (não é aprendizado)

/** Grava ANTES de chamar o modelo (a contagem do limite diário fica exata). */
export async function iniciarInteracao(d: InicioInteracao): Promise<ResultadoInicio> {
  try {
    const r = await prisma.interacaoIa.createMany({
      data: [{
        empresaId: d.empresaId,
        usuarioId: d.usuarioId,
        operacaoId: d.operacaoId,
        sessaoId: d.sessaoId ?? null,
        mensagemUsuario: d.mensagemUsuario.slice(0, LIMITE_MENSAGEM),
        provedor: d.provedor,
        modelo: d.modelo ?? null,
        versaoPrompt: d.versaoPrompt,
        referencias: (d.referencias ?? {}) as object,
        estado: 'INICIADA',
        expiraEm: expiracao(new Date()),
      }],
      skipDuplicates: true,
    })
    const atual = await prisma.interacaoIa.findFirst({
      where: { empresaId: d.empresaId, operacaoId: d.operacaoId },
      select: { id: true, estado: true, resposta: true },
    })
    if (!atual) return { tipo: 'sem_persistencia' }
    if (r.count === 1) return { tipo: 'nova', id: atual.id }
    if (atual.estado === 'CONCLUIDA' && atual.resposta) return { tipo: 'repetida_concluida', resposta: atual.resposta }
    return { tipo: 'em_andamento' }
  } catch (err) {
    log.error('Falha ao registrar início da interação com a IA', {
      empresaId: d.empresaId,
      details: { erro: err instanceof Error ? err.message.slice(0, 160) : 'desconhecido' },
    })
    return { tipo: 'sem_persistencia' }
  }
}

export interface FimInteracao {
  estado: Exclude<EstadoInteracao, 'INICIADA'>
  resposta: string // exatamente o que foi exibido
  latenciaMs: number
  primeiroTrechoMs?: number | null
}

/** Uma única escrita no fim (não por trecho). Falha aqui fica no log como erro. */
export async function concluirInteracao(empresaId: string, id: string, f: FimInteracao): Promise<boolean> {
  try {
    const r = await prisma.interacaoIa.updateMany({
      where: { id, empresaId, estado: 'INICIADA' },
      data: {
        estado: f.estado,
        resposta: f.resposta.slice(0, LIMITE_RESPOSTA),
        latenciaMs: f.latenciaMs,
        primeiroTrechoMs: f.primeiroTrechoMs ?? null,
        concluidoEm: new Date(),
      },
    })
    return r.count === 1
  } catch (err) {
    log.error('Falha ao registrar fim da interação com a IA (resposta exibida, mas NÃO persistida)', {
      empresaId,
      details: { id, estado: f.estado, erro: err instanceof Error ? err.message.slice(0, 160) : 'desconhecido' },
    })
    return false
  }
}

/** Chamadas ao modelo hoje (respostas por fórmula não contam). */
export async function contarChamadasIaHoje(empresaId: string): Promise<number> {
  const inicio = new Date()
  inicio.setHours(0, 0, 0, 0)
  return prisma.interacaoIa.count({
    where: { empresaId, criadoEm: { gte: inicio }, provedor: { not: 'formula' }, deletedAt: null },
  })
}
