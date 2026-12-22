import { NextRequest, NextResponse, after } from 'next/server'
import { validarAcessoConversa } from '@/lib/acesso-conversa'
import { ipDoCliente } from '@/lib/ip-cliente'
import { obterRespostas, vincularConversa } from '@/engine/conversation-engine'
import { interpretarRespostas } from '@/engine/identity-engine'
import { gerarHipoteses, persistirHipoteses } from '@/engine/hipoteses-estrategicas'
import { gerarRetratoEstrategico, registrarClarezaGerada } from '@/engine/retrato-estrategico'
import { persistirDescobertas } from '@/engine/motor-descobertas'
import { registrarClarezaDaConversa } from '@/engine/clareza-engine'
import { agendarRetorno, registrarRetornoDaConversa } from '@/engine/retorno-engine'
import { processarConversa } from '@/engine/cognitive-orchestrator'
import { criarPerguntaVivaSeNecessario, registrarMemoriasEmocionais } from '@/engine/relacao-engine'
import { obterPerguntaAbertaAtiva, empresaJaRespondeu, estaCompativelComSegmento } from '@/engine/pergunta-aberta-service'
import { prismaSeguro } from '@/lib/prisma-tenant-safe'
import { handleApiError } from '@/lib/api-error'
import { assertRateLimit } from '@/lib/rate-limit'
import { requireUserApi } from '@/lib/authorize'
import { AuthenticationError } from '@/lib/app-errors'
import { BusinessRuleError } from '@/lib/app-errors'


// POST /api/conversa/finalizar — gera interpretações e marca conversa como concluída
export async function POST(request: NextRequest) {
  try {
    const usuario = await requireUserApi().catch(() => null)

    const ip = ipDoCliente(request.headers)
    await assertRateLimit(`conversa:${ip}`, 'CONVERSA')

    const token = request.cookies.get('conv_token')?.value
    if (!token) {
      return NextResponse.json({ error: 'Conversa não iniciada' }, { status: 400 })
    }

    await validarAcessoConversa(token, usuario)

    const respostas = await obterRespostas(token)

    const conversa = await prismaSeguro.conversa.findFirst({
      where: { token, concluida: false, deletedAt: null },
      orderBy: { criadaEm: 'desc' },
    })
    if (!conversa) throw new BusinessRuleError('Conversa já finalizada')

    // P108 — não finaliza com pergunta pendente (antes: Retrato com 1 resposta)
    if (conversa.etapa) throw new BusinessRuleError('Ainda faltam perguntas nesta conversa.')
    // P108 — transição atômica: duas finalizações simultâneas não passam juntas
    // (antes, as duas duplicavam hipóteses, descobertas, memórias e perguntas vivas)
    const transicao = await prismaSeguro.conversa.updateMany({
      where: { id: conversa.id, concluida: false },
      data: { concluida: true },
    })
    if (transicao.count === 0) throw new BusinessRuleError('Conversa já finalizada')

    const interpretacoes = await interpretarRespostas(respostas)
    // P70 — as hipóteses nascem das respostas e o Retrato é consequência delas.
    const hipoteses = gerarHipoteses(respostas)
    const retratoEstrategico = gerarRetratoEstrategico(respostas, hipoteses, interpretacoes)

    // P64 — O Retorno: ao finalizar, a conversa agenda o retorno (7 dias).
    // A Ponte não cobra: apenas lembra que quer saber o que aconteceu depois.
    await agendarRetorno(conversa.id).catch(() => {
      // agendamento é opcional — não interrompe a finalização
    })

    let empresaId = conversa.empresaId
    if (!empresaId && usuario) {
      empresaId = usuario.empresaId
      await vincularConversa(token, empresaId)
    }

    if (empresaId) {
      // P108 — after(): a Vercel mantém a função viva até as gravações terminarem
      const eid = empresaId
      after(() => Promise.allSettled([
        processarConversa(eid, token),
        criarPerguntaVivaSeNecessario(eid, respostas),
        registrarMemoriasEmocionais(eid, respostas),
        registrarClarezaGerada(eid, retratoEstrategico, respostas),
        persistirHipoteses(eid, hipoteses, 1),
        persistirDescobertas(eid, respostas, 1),
        registrarClarezaDaConversa(token, eid),
        registrarRetornoDaConversa(token, eid),
      ]))
    }

    let perguntaAberta: { id: string; pergunta: string; beneficio: string } | null = null
    if (empresaId) {
      try {
        const ativa = await obterPerguntaAbertaAtiva()
        if (ativa && !(await empresaJaRespondeu(ativa.id, empresaId))) {
          const compativel = await estaCompativelComSegmento(ativa.segmentosRecomendados, empresaId)
          if (compativel) {
            perguntaAberta = { id: ativa.id, pergunta: ativa.pergunta, beneficio: ativa.beneficio }
          }
        }
      } catch {
        // Pergunta Aberta é opcional — falha não interrompe a finalização
      }
    }

    return NextResponse.json({
      data: {
        interpretacoes,
        retratoEstrategico,
        respostas,
        perguntaAberta,
      },
    })
  } catch (err) {
    return handleApiError(err)
  }
}
