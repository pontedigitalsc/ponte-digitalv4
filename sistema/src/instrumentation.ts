/**
 * P107-B — registro dos handlers de eventos UMA vez por instância do servidor.
 * Antes, o registro era efeito colateral de importar '@/engine': instâncias cujas
 * rotas não importavam esse módulo entregavam eventos a nenhum handler.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  await import('./engine/index')
  const { obterEventBus } = await import('./engine/cognitive-bus')
  const bus = obterEventBus()
  console.info(JSON.stringify({
    level: 'info', service: 'instrumentation', message: 'Handlers de eventos registrados',
    details: { DiagnosticoConcluido: bus.listenerCount('DiagnosticoConcluido'), ResultadoRegistrado: bus.listenerCount('ResultadoRegistrado') },
  }))
}
