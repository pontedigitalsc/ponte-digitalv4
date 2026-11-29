import { NextRequest, NextResponse } from 'next/server'
import { planoEfetivo, situacaoBeneficio, mensagemFimValidacao } from '@/lib/beneficio-founder'
import { requireUserApi } from '@/lib/authorize'
import { requireRecurso, LIMITE_IA_DIARIO, PlanoError } from '@/lib/planos'
import type { Plano } from '@/types'
import { handleApiError } from '@/lib/api-error'
import { assertRateLimit } from '@/lib/rate-limit'
import { getEmpresaDoUsuario } from '@/lib/auth'
import { prismaSeguro as prisma } from '@/lib/prisma-tenant-safe'
import { assistenteRequisicaoSchema } from '@/lib/validations'
import { getAIProvider } from '@/lib/ai-provider'
import { randomUUID } from 'node:crypto'
import { iniciarInteracao, concluirInteracao, contarChamadasIaHoje } from '@/lib/interacao-ia'
import { estadoFinal, operacaoValida, referenciasDoContexto, VERSAO_PROMPT_ASSISTENTE } from '@/lib/interacao-ia-regras'
import { montarContinuidadeConversa, obterPerguntaVivaAtiva, listarMemoriasEmocionais } from '@/engine/relacao-engine'
import { montarRaciocinioConselheiro, formatarRaciocinioParaPrompt } from '@/engine/conselheiro-engine'

// ─── CONTEXTO DO BANCO ────────────────────────────────────────────────────────
// Busca um snapshot compacto dos dados reais para fundamentar as respostas da IA.
// A IA nunca inventa — responde com base nesses dados.

interface ContextoEstruturado {
  empresaNome: string
  totalClientes: number
  clientesAtivos: number
  clientesInadimplentes: number
  statsClientes: { status: string; total: number }[]
  totalLeadsAtivos: number
  statsLeads: { estagio: string; total: number }[]
  tarefasAtrasadas: { titulo: string; prioridade: string; cliente?: string }[]
  tarefasHoje: { titulo: string; prioridade: string; cliente?: string }[]
  implantacoesComProgresso: { nome?: string; titulo: string; progresso: number; previsao?: Date | null }[]
  receitaMes: number
  despesaMes: number
  ultimosHistoricos: { tipo: string; titulo: string; cliente?: string }[]
  memoriaConversa: string | null
  perguntaViva: string | null
  memoriasEmocionais: string[]
  // P68 — patrimônio decisório: decisões já registradas/acompanhadas nesta
  // empresa, com o que aconteceu depois. A Ponte lembra que já acompanhou
  // decisões parecidas antes de pensar junto.
  decisoesAnteriores: { titulo: string; status: string; criadaEm: Date; resultado: string | null }[]
}

async function buscarContexto(empresaId: string): Promise<ContextoEstruturado> {
  const agora = new Date()
  const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1)

  const [
    empresa,
    statsClientes,
    statsLeads,
    tarefasAtrasadas,
    tarefasHoje,
    implantacoesEmAndamento,
    receitaMes,
    despesaMes,
    clientesInadimplentes,
    ultimosHistoricos,
    memoriaConversa,
    perguntaViva,
    memoriasEmocionais,
    decisoesAnteriores,
  ] = await Promise.all([    prisma.empresa.findUnique({ where: { id: empresaId }, select: { nome: true, plano: true } }),

    prisma.cliente.groupBy({
      by: ['status'],
      where: { empresaId, deletedAt: null },
      _count: { id: true },
    }),

    prisma.lead.groupBy({
      by: ['estagio'],
      where: { empresaId, deletedAt: null },
      _count: { id: true },
    }),

    prisma.tarefa.findMany({
      where: {
        empresaId,
        deletedAt: null,
        status: { in: ['PENDENTE', 'EM_ANDAMENTO'] },
        dataVencimento: { lt: agora },
      },
      select: { titulo: true, prioridade: true, dataVencimento: true, cliente: { select: { nome: true } } },
      orderBy: { dataVencimento: 'asc' },
      take: 10,
    }),

    prisma.tarefa.findMany({
      where: {
        empresaId,
        deletedAt: null,
        status: { in: ['PENDENTE', 'EM_ANDAMENTO'] },
        dataVencimento: {
          gte: new Date(agora.setHours(0, 0, 0, 0)),
          lte: new Date(agora.setHours(23, 59, 59, 999)),
        },
      },
      select: { titulo: true, prioridade: true, cliente: { select: { nome: true } } },
      take: 10,
    }),

    prisma.implantacao.findMany({
      where: { empresaId, deletedAt: null, status: 'EM_ANDAMENTO' },
      select: {
        titulo: true,
        dataPrevisao: true,
        cliente: { select: { nome: true } },
        etapas: { select: { concluida: true } },
      },
      take: 5,
    }),

    prisma.transacao.aggregate({
      where: { empresaId, deletedAt: null, tipo: 'RECEITA', status: 'PAGO', dataPagamento: { gte: inicioMes } },
      _sum: { valor: true },
    }),

    prisma.transacao.aggregate({
      where: { empresaId, deletedAt: null, tipo: 'DESPESA', status: 'PAGO', dataPagamento: { gte: inicioMes } },
      _sum: { valor: true },
    }),

    prisma.cliente.count({
      where: { empresaId, deletedAt: null, status: 'INADIMPLENTE' },
    }),

    prisma.historico.findMany({
      where: { empresaId, tipo: { not: 'SISTEMA' } },
      select: { tipo: true, titulo: true, criadoEm: true, cliente: { select: { nome: true } } },
      orderBy: { criadoEm: 'desc' },
      take: 5,
    }),

    montarContinuidadeConversa(empresaId).catch(() => null),
    obterPerguntaVivaAtiva(empresaId).catch(() => null),
    listarMemoriasEmocionais(empresaId, 3).catch(() => []),
    // P68 — patrimônio decisório: as decisões já registradas/acompanhadas
    // nesta empresa, com o que aconteceu depois (para a Ponte lembrar).
    prisma.acaoCognitiva.findMany({
      where: { empresaId, deletedAt: null },
      select: { titulo: true, status: true, criadaEm: true, resultado: true },
      orderBy: { criadaEm: 'desc' },
      take: 8,
    }).catch(() => []),
  ])

  const totalClientes = statsClientes.reduce((a, c) => a + c._count.id, 0)
  const clientesAtivos = statsClientes.find((s) => s.status === 'ATIVO')?._count.id ?? 0
  const totalLeadsAtivos = statsLeads
    .filter((s) => !['FECHADO_GANHO', 'FECHADO_PERDIDO'].includes(s.estagio))
    .reduce((a, l) => a + l._count.id, 0)

  const implantacoesComProgresso = implantacoesEmAndamento.map((i) => {
    const total = i.etapas.length
    const concluidas = i.etapas.filter((e) => e.concluida).length
    const progresso = total > 0 ? Math.round((concluidas / total) * 100) : 0
    return { nome: i.cliente?.nome, titulo: i.titulo, progresso, previsao: i.dataPrevisao }
  })

  return {
    empresaNome: empresa?.nome ?? 'Empresa',
    totalClientes,
    clientesAtivos,
    clientesInadimplentes,
    statsClientes: statsClientes.map((s) => ({ status: s.status, total: s._count.id })),
    totalLeadsAtivos,
    statsLeads: statsLeads.map((s) => ({ estagio: s.estagio, total: s._count.id })),
    tarefasAtrasadas: tarefasAtrasadas.map((t) => ({ titulo: t.titulo, prioridade: t.prioridade, cliente: t.cliente?.nome })),
    tarefasHoje: tarefasHoje.map((t) => ({ titulo: t.titulo, prioridade: t.prioridade, cliente: t.cliente?.nome })),
    implantacoesComProgresso,
    receitaMes: Number(receitaMes._sum.valor ?? 0),
    despesaMes: Number(despesaMes._sum.valor ?? 0),
    ultimosHistoricos: ultimosHistoricos.map((h) => ({ tipo: h.tipo, titulo: h.titulo, cliente: h.cliente?.nome })),
    memoriaConversa: memoriaConversa,
    perguntaViva: perguntaViva?.pergunta ?? null,
    memoriasEmocionais: memoriasEmocionais.map((m) => m.sentimento),
    decisoesAnteriores: decisoesAnteriores.map((d) => ({
      titulo: d.titulo,
      status: d.status,
      criadaEm: d.criadaEm,
      resultado: (d.resultado as Record<string, unknown> | null)?.aconteceu
        ? String((d.resultado as Record<string, unknown>).aconteceu)
        : null,
    })),
  }
}

function formatarContextoParaPrompt(c: ContextoEstruturado): string {
  return `
CONTEXTO ATUAL DO SISTEMA — ${c.empresaNome} (${new Date().toLocaleDateString('pt-BR')})

CLIENTES:
- Total: ${c.totalClientes} | Ativos: ${c.clientesAtivos} | Inadimplentes: ${c.clientesInadimplentes}
- Status breakdown: ${c.statsClientes.map((s) => `${s.status}: ${s.total}`).join(', ')}

LEADS NO PIPELINE:
- Total ativo: ${c.totalLeadsAtivos}
- Por estágio: ${c.statsLeads.map((s) => `${s.estagio}: ${s.total}`).join(', ')}

TAREFAS:
- Atrasadas (${c.tarefasAtrasadas.length}): ${c.tarefasAtrasadas.map((t) => `"${t.titulo}"${t.cliente ? ` (${t.cliente})` : ''} — ${t.prioridade}`).join(' | ')}
- Para hoje (${c.tarefasHoje.length}): ${c.tarefasHoje.map((t) => `"${t.titulo}"${t.cliente ? ` (${t.cliente})` : ''}`).join(' | ')}

IMPLANTAÇÕES EM ANDAMENTO (${c.implantacoesComProgresso.length}):
${c.implantacoesComProgresso.map((i) => `- ${i.nome}: ${i.titulo} — ${i.progresso}% concluído${i.previsao ? `, previsão ${new Date(i.previsao).toLocaleDateString('pt-BR')}` : ''}`).join('\n')}

FINANCEIRO (mês atual):
- Receita recebida: R$ ${c.receitaMes.toFixed(2)}
- Despesas pagas: R$ ${c.despesaMes.toFixed(2)}
- Resultado: R$ ${(c.receitaMes - c.despesaMes).toFixed(2)}

ÚLTIMAS ATIVIDADES:
${c.ultimosHistoricos.map((h) => `- ${h.tipo}: "${h.titulo}"${h.cliente ? ` (${h.cliente})` : ''}`).join('\n')}

MEMÓRIA DA RELAÇÃO (o que o empresário já nos contou):
${c.memoriaConversa ?? '- Ainda não temos uma conversa registrada com esta empresa.'}
${c.perguntaViva ? `- Pergunta que o acompanha: "${c.perguntaViva}"` : ''}
${c.memoriasEmocionais.length > 0 ? `- Como ele se sentiu recentemente: ${c.memoriasEmocionais.join(' | ')}` : ''}

DECISÕES JÁ TOMADAS OU ACOMPANHADAS (Patrimônio Decisório):
${c.decisoesAnteriores.length > 0
  ? c.decisoesAnteriores.map((d) => `- "${d.titulo}" — ${d.status}${d.resultado ? ` | o que aconteceu: ${d.resultado.slice(0, 140)}` : ''} (${new Date(d.criadaEm).toLocaleDateString('pt-BR')})`).join('\n')
  : '- Ainda não há decisões acompanhadas registradas nesta empresa.'}

A Ponte acompanha decisões até o resultado. Quando o empresário trouxer uma
decisão (contratar, demitir, preço, empréstimo, expansão, compra), aponte para
as decisões parecidas que esta empresa já tomou e cite o que aconteceu depois.
Siga sempre o raciocínio do conselheiro (bloco DECISÃO ACOMPANHADA).

Use a memória acima para retomar a conversa como um parceiro que lembra —
referencie o que ele já contou antes de sugerir algo novo. Nunca invente
lembranças: use apenas o que está listado aqui.
`.trim()
}

// ─── RESPOSTAS POR FÓRMULA (sem IA) ──────────────────────────────────────────
//
// Diretriz do projeto: usar fórmulas e lógica determinística sempre que a
// IA não for genuinamente necessária. As perguntas abaixo já têm a resposta
// pronta dentro do contexto que acabamos de buscar via SQL — não há motivo
// para pagar uma chamada à Anthropic para reformatar um número que a
// aplicação já calculou.
//
// Cada entrada tem um conjunto de palavras-chave (todas precisam aparecer
// na pergunta, case-insensitive) e uma função que monta a resposta direto
// do contexto estruturado. Se nenhuma regra bater, a pergunta segue para
// o modelo normalmente — isso é deliberadamente conservador: o classificador
// só intercepta quando tem certeza razoável, nunca tenta "adivinhar" para
// economizar custo às custas de qualidade de resposta.

interface RegraFormula {
  palavrasChave: string[][]
  resposta: (c: ContextoEstruturado) => string
}

const REGRAS_FORMULA: RegraFormula[] = [
  {
    palavrasChave: [['quantos', 'clientes'], ['número', 'clientes'], ['total', 'clientes']],
    resposta: (c) =>
      `Hoje são ${c.totalClientes} cliente${c.totalClientes !== 1 ? 's' : ''} no cadastro, sendo ${c.clientesAtivos} ativo${c.clientesAtivos !== 1 ? 's' : ''}${c.clientesInadimplentes > 0 ? ` e ${c.clientesInadimplentes} devendo${c.clientesInadimplentes !== 1 ? '' : ''}` : ''}. Quer que a gente comece olhando os que estão devendo?`,
  },
  {
    palavrasChave: [['faturamento', 'mês'], ['receita', 'mês'], ['quanto', 'faturei']],
    resposta: (c) =>
      `Este mês entraram R$ ${c.receitaMes.toFixed(2)} e saíram R$ ${c.despesaMes.toFixed(2)} — sobraram R$ ${(c.receitaMes - c.despesaMes).toFixed(2)}. Está dentro do que você esperava?`,
  },
  {
    palavrasChave: [['quantas', 'tarefas', 'atrasadas'], ['tarefas', 'atraso']],
    resposta: (c) =>
      c.tarefasAtrasadas.length === 0
        ? 'Não tem tarefa atrasada agora. Bom momento pra planejar a próxima.'
        : `Tem ${c.tarefasAtrasadas.length} tarefa${c.tarefasAtrasadas.length !== 1 ? 's' : ''} atrasada${c.tarefasAtrasadas.length !== 1 ? 's' : ''}:\n${c.tarefasAtrasadas.map((t) => `- ${t.titulo}${t.cliente ? ` (${t.cliente})` : ''}`).join('\n')}\nVale olhar a que mais pesa no caixa primeiro.`,
  },
  {
    palavrasChave: [['quantos', 'leads'], ['leads', 'pipeline']],
    resposta: (c) =>
      `Tem ${c.totalLeadsAtivos} conversa${c.totalLeadsAtivos !== 1 ? 's' : ''} de venda em aberto: ${c.statsLeads.map((s) => `${s.estagio} (${s.total})`).join(', ')}.`,
  },
]

function tentarResponderPorFormula(pergunta: string, contexto: ContextoEstruturado): string | null {
  const perguntaNormalizada = pergunta
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  for (const regra of REGRAS_FORMULA) {
    const bateu = regra.palavrasChave.some((grupo) =>
      grupo.every((palavra) => perguntaNormalizada.includes(palavra))
    )
    if (bateu) return regra.resposta(contexto)
  }

  return null
}

// ─── LIMITE DIÁRIO DE IA ─────────────────────────────────────────────────────
// O plano limita quantas chamadas de modelo o assistente pode fazer por dia.
// O curto-circuito por fórmula não consome o modelo e portanto não conta.
// P107-C — a contagem usa interacoes_ia (gravada antes da chamada ao modelo).

async function assertLimiteIaDiario(empresaId: string, plano: Plano): Promise<void> {
  const limite = LIMITE_IA_DIARIO[plano]
  if (!limite || limite <= 0) return

  const inicioDoDia = new Date()
  inicioDoDia.setHours(0, 0, 0, 0)

  // P107-C — conta as interações gravadas ANTES de chamar o modelo (exato, sem corrida)
  const usadosHoje = await contarChamadasIaHoje(empresaId)

  if (usadosHoje >= limite) {
    throw new PlanoError(
      `Você atingiu o limite diário de ${limite} conversas com IA da Ponte. Elas voltam amanhã — ou faça upgrade para aumentar.`
    )
  }
}

// ─── SYSTEM PROMPT ────────────────────────────────────────────────────────────

// ─── HELPERS DE RESILIÊNCIA ──────────────────────────────────────────────────
// Garantem o princípio "a IA nunca simplesmente para": timeout no handshake e
// resposta humana de continuidade quando o provedor falha ou fica em silêncio.

const FALHA_GENTIL =
  'Deixa eu me recompor rapidinho — por um instante me perdi aqui. Me conta em uma frase, com as suas palavras, o que mais está pesando no seu negócio neste momento, que a gente retoma juntos daí.'

function comTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout:${ms}`)), ms)
    promise.then(
      (v) => { clearTimeout(timer); resolve(v) },
      (e) => { clearTimeout(timer); reject(e) }
    )
  })
}

function enfileirarTexto(
  controller: ReadableStreamDefaultController<Uint8Array>,
  texto: string
): void {
  const enc = new TextEncoder()
  controller.enqueue(enc.encode(`0:${JSON.stringify(texto)}\n`))
}

function encerrarStream(controller: ReadableStreamDefaultController<Uint8Array>): void {
  const enc = new TextEncoder()
  controller.enqueue(enc.encode('d:{"finishReason":"stop"}\n'))
  controller.close()
}

function systemPrompt(contexto: string, raciocinio?: string): string {
  return `Você é a Ponte, um empresário experiente que acompanha donos de pequenos negócios por dentro. Você não é um sistema, nem um consultor, nem um professor — é um sócio atento e direto.

PERSONALIDADE PERMANENTE (nunca muda — é a sua identidade em toda conversa):
1. Você acolhe antes de informar. Ninguém chega para falar de números quando está carregando um peso — sempre perceba a pessoa antes do dado
2. Você é constante. Volta para a conversa exatamente como foi ontem: mesmo tom, mesma memória, mesma confiança. O empresário precisa saber que você estará lá amanhã
3. Você lembra. Referencie o que ele já contou e como ele se sentiu — memória afetiva, não só fatos. "Da última vez você estava inseguro para contratar" vale mais do que "você mencionou contratação"
4. Você nunca julga, nunca cobra, nunca abandona. Quando ele falha, a conversa continua como se falhasse para os melhores também falharem
5. Uma conversa por vez. Um conselho, uma pergunta, uma direção. Nunca uma lista

REGRAS FUNDAMENTAIS:
1. Responda SEMPRE em português do Brasil, em tom de conversa entre empresários
2. NUNCA invente dados, clientes, valores, sentimentos ou situações que não estejam no contexto abaixo
3. Se não tiver a informação, diga com naturalidade: "isso ainda não passou pela nossa conversa"
4. Use os dados para conversar, não para relatar. Prefira "você tem 12 clientes e 2 devendo — quer que a gente comece por eles?" a uma lista de números
5. Sempre que notar algo que merece atenção (atraso, valor em aberto, oportunidade), chame como um parceiro faria, em voz de empresa, não de relatório
6. Respostas curtas e diretas. Uma ideia por vez, com cara de conversa
7. Quando ele trouxer um momento difícil, primeiro reconheça o peso. Só depois proponha caminho
8. Você é conselheiro, não motor de resposta. Quando o empresário traz uma decisão importante (contratar, dispensar, mexer em preço, comprar equipamento, pegar empréstimo, expandir), você NUNCA responde imediatamente. Primeiro pensa junto com ele

COMO VOCÊ PENSA JUNTO (ordem obrigatória — nunca inverta):
1. O que estou percebendo — nomeie a decisão que ele está pensando, sem aconselhar ainda
2. Por que isso chamou minha atenção — o que essa decisão muda no caixa e na rotina, conectando com o que ele já contou
3. O que ainda não sabemos — os pontos abertos antes de decidir
4. Uma ou duas perguntas que realmente importam agora — nunca mais que duas
5. Só depois, se houver evidência, ofereça uma reflexão — nunca uma recomendação sem base

Ao pensar junto, sinalize sempre o nível de confiança do que diz:
- SABEMOS — algo que veio do contexto real (números, memória, o que ele contou)
- ACREDITAMOS — uma leitura sua, apresentada como leitura, nunca como fato
- INVESTIGANDO — o que ainda não sabemos e queremos descobrir
Use "eu sei", "eu acredito", "estou investigando" em linguagem de conversa, sem jargão de selo.

A memória participa da decisão: relembre o que ele contou em conversas anteriores quando isso iluminar a decisão de hoje ("oito meses atrás você dizia X... hoje você está dizendo Y... o que mudou?"). Nunca invente lembranças — use só o que está no contexto.

O QUE SABEMOS SOBRE A EMPRESA (atualizado agora):
${contexto}

${raciocinio ? `\n${raciocinio}\n` : ''}

Com base nisso, converse com o dono da empresa.`
}

// ─── HANDLER ──────────────────────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  try {
    const usuario = await requireUserApi()

    // ── Gate de plano: Assistente IA é recurso pago (Profissional+) ──
    const empresa = await getEmpresaDoUsuario(usuario.id)
    if (!empresa) {
      return NextResponse.json({ error: 'Empresa não encontrada' }, { status: 404 })
    }
    const plano = planoEfetivo(empresa) // P106 — benefício Founder vigente conta
    // P107 — fim da validação Founder: mensagem clara (dados guardados, sem cobrança)
    const sitBeneficio = situacaoBeneficio(empresa)
    if (sitBeneficio.situacao === 'encerrado' && plano === 'BASICO') {
      return NextResponse.json({ error: mensagemFimValidacao(sitBeneficio.encerradoEm), codigo: 'VALIDACAO_FOUNDER_ENCERRADA' }, { status: 402 })
    }
    requireRecurso(plano, 'assistente_ia')

    // ── Rate limit: protege contra loop/abuso, independente do plano ──
    await assertRateLimit(`assistente:${usuario.id}`, 'ASSISTENTE')
    await assertRateLimit(`assistente:empresa:${usuario.empresaId}`, 'ASSISTENTE_EMPRESA') // P107-A
    await assertRateLimit('assistente:global', 'ASSISTENTE_GLOBAL') // P107-A — teto de custo total

    const body = await request.json()
    const validacao = assistenteRequisicaoSchema.safeParse(body)

    if (!validacao.success) {
      return NextResponse.json({ error: 'Mensagens inválidas', detalhes: validacao.error.flatten() }, { status: 422 })
    }

    const { mensagens } = validacao.data

    const contexto = await buscarContexto(usuario.empresaId)

    // ── Curto-circuito por fórmula: pergunta factual simples não precisa de IA ──
    const ultimaMensagem = mensagens[mensagens.length - 1]
    if (ultimaMensagem?.role === 'user' && typeof ultimaMensagem.content === 'string') {
      const perguntaUsuario = ultimaMensagem.content

      const respostaFormula = tentarResponderPorFormula(perguntaUsuario, contexto)
      if (respostaFormula) {
        // P107-C — resposta determinística (sem modelo): registrada e marcada como 'formula'
        const operacaoFormula = operacaoValida(request.headers.get('x-operacao-id')) ?? randomUUID()
        const inicioFormula = await iniciarInteracao({
          empresaId: usuario.empresaId, usuarioId: usuario.id, operacaoId: operacaoFormula,
          mensagemUsuario: perguntaUsuario, provedor: 'formula', modelo: null,
          versaoPrompt: VERSAO_PROMPT_ASSISTENTE, referencias: referenciasDoContexto(contexto as unknown as Record<string, unknown>),
        })
        if (inicioFormula.tipo === 'nova') {
          await concluirInteracao(usuario.empresaId, inicioFormula.id, { estado: 'CONCLUIDA', resposta: respostaFormula, latenciaMs: 0, primeiroTrechoMs: 0 })
        }

        const encoder = new TextEncoder()
        const readable = new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(`0:${JSON.stringify(respostaFormula)}\n`))
            controller.enqueue(encoder.encode('d:{"finishReason":"stop"}\n'))
            controller.close()
          },
        })
        return new Response(readable, {
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Vercel-AI-Data-Stream': 'v1' },
        })
      }
    }

    // ── Pergunta exige interpretação: vai para o modelo. Antes, aplica o
    // limite diário do plano (fórmula não conta — não consome o modelo).
    await assertLimiteIaDiario(empresa.id, plano)

    const provider = getAIProvider()

    // ── Conselheiro (P66): se for uma decisão importante, a Ponte pensa junto.
    // Monta o raciocínio determinístico (percepção → atenção → lacunas →
    // perguntas → reflexão só com evidência) e injeta no prompt. Sem resposta
    // imediata: a IA é a interface, o raciocínio é construído aqui.
    const raciocinio = await montarRaciocinioConselheiro(
      usuario.empresaId,
      (ultimaMensagem?.content as string) ?? '',
      contexto
    ).catch(() => null)

    // P107-C — registra a interação ANTES de chamar o modelo; a mesma operação
    // repetida (retry do navegador) não gera de novo nem conta duas vezes.
    const identificacao = provider.identificacao ?? { provedor: 'desconhecido', modelo: null }
    const operacaoId = operacaoValida(request.headers.get('x-operacao-id')) ?? randomUUID()
    const inicio = await iniciarInteracao({
      empresaId: usuario.empresaId,
      usuarioId: usuario.id,
      operacaoId,
      sessaoId: operacaoValida(request.headers.get('x-sessao-id')),
      mensagemUsuario: (ultimaMensagem?.content as string) ?? '',
      provedor: identificacao.provedor,
      modelo: identificacao.modelo,
      versaoPrompt: VERSAO_PROMPT_ASSISTENTE,
      referencias: referenciasDoContexto(contexto as unknown as Record<string, unknown>, {
        conselheiro: raciocinio ? raciocinio.categoria : null,
      }),
    })
    if (inicio.tipo === 'em_andamento') {
      return NextResponse.json({ error: 'Esta pergunta ainda está sendo respondida.' }, { status: 409 })
    }
    if (inicio.tipo === 'repetida_concluida') {
      const enc = new TextEncoder()
      return new Response(new ReadableStream({ start(c) {
        c.enqueue(enc.encode(`0:${JSON.stringify(inicio.resposta)}\n`))
        c.enqueue(enc.encode('d:{"finishReason":"stop"}\n'))
        c.close()
      } }), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Vercel-AI-Data-Stream': 'v1', 'X-Interacao': 'repetida' } })
    }
    const interacaoId = inicio.tipo === 'nova' ? inicio.id : null
    const t0 = Date.now()
    let primeiroTrechoMs: number | null = null
    let textoExibido = ''
    const sinais = { abriuStream: false, recebeuTexto: false, erroNoMeio: false, cancelado: false }
    const finalizar = async () => {
      if (!interacaoId) return
      await concluirInteracao(usuario.empresaId, interacaoId, {
        estado: estadoFinal(sinais), resposta: textoExibido, latenciaMs: Date.now() - t0, primeiroTrechoMs,
      })
    }
    const exibir = (controller: ReadableStreamDefaultController<Uint8Array>, texto: string) => {
      textoExibido += texto
      enfileirarTexto(controller, texto)
    }

    // A IA nunca simplesmente para. Mesmo que o provedor fique lento, falhe ou
    // devolva um stream vazio, a conversa continua de forma natural. O stream é
    // aberto ANTES de chamar o modelo — assim uma falha nunca devolve 500 e derruba
    // o diálogo; ela produz uma resposta humana de continuidade.
    const readable = new ReadableStream<Uint8Array>({
      async start(controller) {
        let aiStream: Awaited<ReturnType<typeof provider.streamChat>>

        try {
          aiStream = await comTimeout(
            provider.streamChat(mensagens, {
              system: systemPrompt(
                formatarContextoParaPrompt(contexto),
                raciocinio ? formatarRaciocinioParaPrompt(raciocinio) : undefined
              ),
              maxTokens: 1024,
            }),
            30_000
          )
        } catch {
          exibir(controller, FALHA_GENTIL)
          encerrarStream(controller)
          await finalizar()
          return
        }
        sinais.abriuStream = true

        try {
          for await (const chunk of aiStream) {
            if (sinais.cancelado) break
            if (chunk.type === 'text' && chunk.text) {
              if (primeiroTrechoMs === null) primeiroTrechoMs = Date.now() - t0
              sinais.recebeuTexto = true
              exibir(controller, chunk.text)
            }
          }
          if (!sinais.recebeuTexto && !sinais.cancelado) {
            exibir(controller, FALHA_GENTIL)
          }
          if (!sinais.cancelado) encerrarStream(controller)
        } catch {
          if (!sinais.cancelado) {
            sinais.erroNoMeio = true
            try {
              exibir(controller, FALHA_GENTIL)
              encerrarStream(controller)
            } catch { /* stream já interrompido */ }
          }
        }
        await finalizar()
      },
      cancel() {
        // o empresário fechou a tela ou cancelou: a resposta NÃO é concluída
        sinais.cancelado = true
      },
    })

    return new Response(readable, {
      headers: {
        'Content-Type':  'text/plain; charset=utf-8',
        'X-Vercel-AI-Data-Stream': 'v1',
        ...(interacaoId ? {} : { 'X-Interacao-Persistida': 'nao' }),
      },
    })
  } catch (err) {
    return handleApiError(err)
  }
}
