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
    return (
      <div className="mx-auto max-w-xl space-y-4 animate-fade-in py-10">
        <h2 className="text-xl font-semibold tracking-tight">Assistente</h2>
        <div className="rounded-xl border bg-card p-6 space-y-3">
          <p className="text-sm leading-relaxed">
            O assistente conversa com você usando o que a Ponte já sabe da sua empresa. Ele faz parte do
            programa Founder e ainda não está liberado na sua conta.
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Enquanto isso, a sua leitura continua na conversa guiada, que não depende do assistente.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href="/conversa" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Continuar a conversa</Link>
            <Link href="/tornar-se-fundador" className="rounded-lg border px-4 py-2 text-sm font-medium">Conhecer o programa Founder</Link>
          </div>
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
