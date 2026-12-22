import { NextRequest, NextResponse } from 'next/server'
import { ipDoCliente } from '@/lib/ip-cliente'
import { prismaSeguro as prisma } from '@/lib/prisma-tenant-safe'
import { founderSolicitacaoSchema, rotuloEquipeFounder, type FounderSolicitacaoInput } from '@/lib/validations'
import { handleApiError } from '@/lib/api-error'
import { assertRateLimit } from '@/lib/rate-limit'
import { getCurrentUser } from '@/lib/auth'
import { createLogger } from '@/lib/logger'
import { FOUNDER_WHATSAPP_NUMERO } from '@/engine/founder-operacoes'

const log = createLogger('api', 'founder-solicitar')

function montarResumoWhatsApp(dados: FounderSolicitacaoInput): string {
  const linhas: string[] = []
  linhas.push('RESUMO - PEDIDO FOUNDER | PONTE DIGITAL')
  linhas.push('')
  linhas.push(`EMPRESA: ${dados.nomeEmpresa}`)
  linhas.push(`RESPONSAVEL: ${dados.responsavel}`)
  linhas.push(`SEGMENTO: ${dados.segmento}`)
  linhas.push(`CIDADE/REGIAO: ${dados.cidadeRegiao}`)
  const equipe = rotuloEquipeFounder(dados.equipe)
  if (equipe) linhas.push(`EQUIPE: ${equipe}`)
  linhas.push('')
  linhas.push('O QUE A EMPRESA FAZ')
  linhas.push(dados.oQueEmpresaFaz)
  linhas.push('')
  linhas.push('PRINCIPAL DESAFIO')
  linhas.push(dados.principalDesafio)
  linhas.push('')
  linhas.push('O QUE GOSTARIA DE ENXERGAR')
  linhas.push(dados.gostariaEnxergar)
  linhas.push('')
  linhas.push('MOTIVACAO')
  linhas.push(dados.motivacao)
  return linhas.join('\n')
}

export async function POST(request: NextRequest) {
  try {
    const ip = ipDoCliente(request.headers)
    await assertRateLimit(`founder-solicitacao:${ip}`, 'FOUNDER_SOLICITACAO')

    const body = await request.json().catch(() => null)
    const parsed = founderSolicitacaoSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Confira os campos marcados e tente novamente.', detalhes: parsed.error.flatten().fieldErrors },
        { status: 422 }
      )
    }

    const dados = parsed.data

    // Usuário autenticado (opcional): vincula a solicitação à identidade.
    const usuario = await getCurrentUser().catch(() => null)

    // P108 — clique duplo/reenvio (inclusive simultâneo): o mesmo pedido em 10 min
    // devolve o já registrado. Lock transacional por pedido serializa os envios.
    const chavePedido = `founder:${dados.nomeEmpresa.trim().toLowerCase()}|${dados.responsavel.trim().toLowerCase()}`
    const solicitacao = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${chavePedido}))`
      const repetida = await tx.solicitacaoFounder.findFirst({
        where: {
          nomeEmpresa: { equals: dados.nomeEmpresa.trim(), mode: 'insensitive' },
          responsavel: { equals: dados.responsavel.trim(), mode: 'insensitive' },
          status: 'PENDING',
          deletedAt: null,
          criadoEm: { gte: new Date(Date.now() - 10 * 60_000) },
        },
      })
      if (repetida) return repetida
      return tx.solicitacaoFounder.create({
        data: {
          nomeEmpresa: dados.nomeEmpresa,
          responsavel: dados.responsavel,
          segmento: dados.segmento,
          cidadeRegiao: dados.cidadeRegiao,
          equipe: dados.equipe ?? null,
          oQueEmpresaFaz: dados.oQueEmpresaFaz,
          principalDesafio: dados.principalDesafio,
          gostariaEnxergar: dados.gostariaEnxergar,
          motivacao: dados.motivacao,
          status: 'PENDING',
          origem: 'SITE',
          usuarioId: usuario?.id ?? null,
        },
      })
    })

    const resumo = montarResumoWhatsApp(dados)
    const whatsappUrl = `https://wa.me/${FOUNDER_WHATSAPP_NUMERO}?text=${encodeURIComponent(resumo)}`

    log.info('Solicitação Founder registrada', {
      details: { solicitacaoId: solicitacao.id, autenticado: usuario != null },
    })

    return NextResponse.json({
      data: { solicitacaoId: solicitacao.id, whatsappUrl, resumo },
    })
  } catch (err) {
    return handleApiError(err)
  }
}
