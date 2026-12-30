import { requireUser } from '@/lib/auth'
import { gerarDecisoes, classificarDecisoesPorPrioridade, enriquecerDecisoesComTrust, filtrarDecisoesPorRelevancia, obterEstadoCognitivoCompleto } from '@/engine'
import { Card, CardContent, CardHeader, CardTitle, Badge } from '@/components/ui/card'
import { PensarAntesDeDecidir } from '@/components/decisao/pensar-antes-de-decidir'

const COR_PRIORIDADE: Record<string, string> = {
  URGENTE: 'destructive',
  ALTA: 'warning',
  MEDIA: 'info',
  BAIXA: 'secondary',
}

const NIVEL_LABEL: Record<string, string> = {
  URGENTE: 'Agora',
  ALTA: 'Nesta semana',
  MEDIA: 'Quando puder',
  BAIXA: 'Vale acompanhar',
}

const TIPO_ACAO_LABEL: Record<string, string> = {
  registrar: 'Registrar',
  revisar: 'Revisar',
  contatar: 'Contatar um cliente',
  negociar: 'Negociar',
  organizar: 'Organizar',
  mapear: 'Mapear',
  conversar: 'Conversar',
  analisar: 'Analisar',
  planejar: 'Planejar',
}

const DIFICULDADE_LABEL: Record<string, string> = {
  alta: 'Alto esforço',
  media: 'Esforço médio',
  baixa: 'Baixo esforço',
}

// P112 — índices em cor NEUTRA: vermelho/amarelo ficam reservados a riscos reais
// (antes, "Importância 100%" aparecia em vermelho como se fosse um alarme).
function BarraIndice({ value, label }: { value: number; label: string }) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">{value}%</span>
      </div>
      <div className="h-1 w-full rounded-full bg-secondary" role="img" aria-label={`${label}: ${value}%`}>
        <div className="h-1 rounded-full bg-primary/70" style={{ width: `${Math.min(value, 100)}%` }} />
      </div>
    </div>
  )
}

// P112 — cada bloco responde uma pergunta; só aparece se houver dado real para ele.
function Bloco({ titulo, children, tom = 'neutro' }: { titulo: string; children: React.ReactNode; tom?: 'neutro' | 'alerta' }) {
  return (
    <div className={tom === 'alerta' ? 'border-l-2 border-amber-500/60 pl-3' : 'border-l-2 border-primary/25 pl-3'}>
      <p className={tom === 'alerta' ? 'text-xs font-semibold text-amber-800 dark:text-amber-300' : 'text-xs font-semibold text-foreground/80'}>{titulo}</p>
      <div className="mt-1 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </div>
  )
}

export default async function CentroDecisaoPage() {
  const usuario = await requireUser()
  const estado = await obterEstadoCognitivoCompleto(usuario.empresaId, { incluirAuditoria: false, registrarVisualizacao: true })
  const decisoes = await gerarDecisoes(usuario.empresaId)
  const decisoesComTrust = await enriquecerDecisoesComTrust(decisoes, usuario.empresaId)
  const decisoesFiltradas = filtrarDecisoesPorRelevancia(decisoesComTrust, estado.contexto ?? undefined)

  // P52 — recomendações contam história: para cada categoria, juntamos os
  // resultados reais que já vieram (outcomes), para mostrar "de onde veio
  // e o que já aconteceu" em vez de uma sugestão solta.
  const outcomesPorCategoria = new Map<string, string[]>()
  for (const o of estado.topOutcomes ?? []) {
    const cat = o.categoria ?? 'GERAL'
    const arr = outcomesPorCategoria.get(cat) ?? []
    arr.push(o.descricao)
    outcomesPorCategoria.set(cat, arr)
  }

  const MAX_POR_GRUPO = 5

const grupos = {
  URGENTE: decisoesFiltradas.filter((d) => d.prioridade >= 4).slice(0, MAX_POR_GRUPO),
  ALTA: decisoesFiltradas.filter((d) => d.prioridade === 3).slice(0, MAX_POR_GRUPO),
  MEDIA: decisoesFiltradas.filter((d) => d.prioridade === 2).slice(0, MAX_POR_GRUPO),
  BAIXA: decisoesFiltradas.filter((d) => d.prioridade <= 1).slice(0, MAX_POR_GRUPO),
}

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">O que merece sua atenção hoje</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Reuni aqui o que considero mais importante para sua empresa agora, com base em tudo que conhecemos do seu negócio.
        </p>
      </div>

      <div className="grid grid-cols-4 gap-3">
        {Object.entries(grupos).map(([nivel, lista]) => (
          <Card key={nivel}>
            <CardHeader className="p-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">{NIVEL_LABEL[nivel] ?? nivel}</CardTitle>
                <Badge variant={COR_PRIORIDADE[nivel] as never}>{lista.length}</Badge>
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className="space-y-4">
        {Object.entries(grupos).map(([nivel, lista]) =>
          lista.length > 0 ? (
            <div key={nivel} className="space-y-3">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">{NIVEL_LABEL[nivel] ?? nivel} ({lista.length})</h3>
              {lista.map((d) => {
                const outcomesDaCategoria = outcomesPorCategoria.get(d.categoria) ?? []
                return (
                <Card key={d.id}>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between">
                      <div className="space-y-1">
                        <CardTitle className="text-base">{d.titulo}</CardTitle>
                        <p className="text-sm text-muted-foreground">{d.descricao}</p>
                      </div>
                      <Badge variant={COR_PRIORIDADE[nivel] as never}>{NIVEL_LABEL[nivel] ?? nivel}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Bloco titulo="Por que merece atenção">
                      <p className="text-foreground">{d.motivo}</p>
                    </Bloco>
                    {(d.evidenciasChave.length > 0 || outcomesDaCategoria.length > 0) && (
                      <Bloco titulo="O que se sabe até agora">
                        {d.evidenciasChave.length > 0 && <p>Nasceu de: {d.evidenciasChave.join('; ')}.</p>}
                        {outcomesDaCategoria.length > 0 && <p>O que já veio disso: {outcomesDaCategoria[0]}</p>}
                      </Bloco>
                    )}
                    {d.riscos.length > 0 && (
                      <Bloco titulo="Se não for cuidado" tom="alerta">
                        <ul className="list-disc space-y-0.5 pl-4">
                          {d.riscos.map((r, i) => <li key={`r-${i}`}>{r}</li>)}
                        </ul>
                      </Bloco>
                    )}
                    {d.desconhecidos.length > 0 && (
                      <Bloco titulo="O que ainda precisa ser confirmado">
                        <ul className="list-disc space-y-0.5 pl-4">
                          {d.desconhecidos.map((u, i) => <li key={`u-${i}`}>{u}</li>)}
                        </ul>
                      </Bloco>
                    )}
                    <Bloco titulo="O que pode ser feito">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="outline" className="text-xs">Próximo passo: {TIPO_ACAO_LABEL[d.tipoAcao] ?? d.tipoAcao}</Badge>
                        <Badge variant="outline" className="text-xs">{DIFICULDADE_LABEL[d.dificuldade] ?? d.dificuldade}</Badge>
                      </div>
                    </Bloco>
                    <div className="space-y-2 border-t pt-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <BarraIndice value={d.prioridade * 20} label="Importância" />
                        <BarraIndice value={d.trustScore?.scoreAtual ?? 50} label="Nossa confiança" />
                        <BarraIndice value={d.relevancia} label="Atenção" />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        A confiança mostra o quanto acreditamos nessa recomendação, com base no que você já nos contou.
                      </p>
                    </div>
                  </CardContent>
                </Card>
                )
              })}
            </div>
          ) : null
        )}
        {decisoesFiltradas.length === 0 && (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              Por enquanto, nada precisa de atenção imediata. Quando algo surgir, vou trazer aqui.
            </CardContent>
          </Card>
        )}
      </div>

      <div className="border-t border-border/60 pt-8">
        {/* P61 — Pensar antes de decidir: o próprio empresário registra a decisão */}
        <PensarAntesDeDecidir />
      </div>
    </div>
  )
}
