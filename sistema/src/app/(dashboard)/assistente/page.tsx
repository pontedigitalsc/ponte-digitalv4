import { Metadata } from 'next'
import Link from 'next/link'
import { requireUser, getEmpresaDoUsuario } from '@/lib/auth'
import { temAcessoRecurso } from '@/lib/planos'
import { planoEfetivo } from '@/lib/beneficio-founder'
import type { Plano } from '@/types'
import { obterEstadoCognitivoCompleto, experienceEngine, decidirContexto } from '@/engine'
import { Chat } from '@/components/assistente/chat'
import { BriefingCard } from '@/components/cognitive/briefing-card'
import { NotificacaoCard } from '@/components/cognitive/notification-card'
import { IndiceSaudeCard } from '@/components/cognitive/health-score-card'

export const metadata: Metadata = { title: 'Assistente' }

export default async function AssistentePage() {
  const usuario = await requireUser().catch(() => null)

  if (!usuario) {
    return <Chat contexto={null} />
  }

  // P110 — sem o recurso no plano, a tela diz isso ANTES de a pessoa escrever
  // (antes: o campo aparecia e a resposta era um erro 402). Nada é liberado aqui.
  const empresa = await getEmpresaDoUsuario(usuario.id)
  // P111 — mesma regra do servidor: o benefício Founder vigente conta (antes, só o plano contratado)
  if (empresa && !temAcessoRecurso(planoEfetivo(empresa) as Plano, 'assistente_ia')) {
    // P112 — o plano BÁSICO não é um "chat bloqueado": mostra o que já funciona
    // na conta (só caminhos reais do produto) e onde o assistente entra depois.
    const disponiveis = [
      { href: '/conversa', titulo: 'Conversa guiada', texto: 'Continue contando como a empresa funciona. É daqui que a Ponte aprende.' },
      { href: '/minha-empresa-hoje', titulo: 'Minha empresa', texto: 'O que a Ponte já entendeu sobre o seu negócio até agora.' },
      { href: '/centro-decisao', titulo: 'O que merece atenção', texto: 'O que considero mais importante agora, e por quê.' },
      { href: '/memoria', titulo: 'Memória da empresa', texto: 'Decisões, aprendizados e clarezas guardados ao longo do tempo.' },
    ]
    return (
      <div className="mx-auto max-w-2xl space-y-8 animate-fade-in py-8">
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold tracking-tight">Assistente</h2>
          <p className="max-w-xl text-[15px] leading-relaxed text-muted-foreground">
            O assistente conversa com você usando o que a Ponte já sabe da sua empresa. Ele faz parte do
            programa Founder e ainda não está liberado na sua conta.
          </p>
        </div>
        <section aria-labelledby="ja-disponivel" className="space-y-3">
          <h3 id="ja-disponivel" className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            O que você já pode usar agora
          </h3>
          <ul className="grid gap-3 sm:grid-cols-2">
            {disponiveis.map((d) => (
              <li key={d.href}>
                <Link
                  href={d.href}
                  className="group block h-full rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <p className="text-[15px] font-semibold group-hover:text-primary">{d.titulo}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{d.texto}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <div className="flex flex-col gap-3 rounded-xl border border-dashed p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Com o assistente, você pergunta com as suas palavras e ele responde a partir do que a Ponte já registrou.
          </p>
          <Link href="/tornar-se-fundador" className="shrink-0 rounded-lg border px-4 py-2 text-center text-sm font-medium hover:bg-accent">
            Conhecer o programa Founder
          </Link>
        </div>
      </div>
    )
  }

  const [experience, estado] = await Promise.all([
    experienceEngine.obterAssistenteExperience(usuario.empresaId),
    obterEstadoCognitivoCompleto(usuario.empresaId, { registrarVisualizacao: true }),
  ])

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">Assistente</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          {experience.narrativa.texto}
        </p>
      </div>

      {experience.briefing && (
        <BriefingCard briefing={experience.briefing} />
      )}

      {experience.notifications.length > 0 && (
        <NotificacaoCard notifications={experience.notifications} />
      )}

      {experience.healthScore && (
        <IndiceSaudeCard healthScore={experience.healthScore} />
      )}

      <Chat
        contexto={await decidirContexto(usuario.empresaId)}
        identidade={estado.identidade}
        decisao={estado.decisao}
        acoesAtivas={estado.acoesAtivas}
        feedbackRecente={estado.feedbackRecente}
        jornada={estado.jornada}
        impacto={estado.impacto}
      />
    </div>
  )
}
