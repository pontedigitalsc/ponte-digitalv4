/**
 * P110 — o que o diagnóstico ensina precisa chegar à empresa.
 *
 * O caminho normal é: conversa ANÔNIMA → finalização → cadastro. Na finalização
 * ainda não existe empresa, então hipóteses, descobertas, pergunta viva, memórias
 * e clareza não eram gravadas — e o cadastro só vinculava a conversa. Todo
 * empresário que seguia o funil entrava num painel que não sabia nada do que
 * ele contou. Esta função é o ÚNICO ponto que grava esse aprendizado; é chamada
 * na finalização (quem já tem conta) e no cadastro (quem acabou de criar).
 * Determinística: recalcula a partir das respostas gravadas, sem IA.
 */
import { interpretarRespostas } from '@/engine/identity-engine'
import { gerarHipoteses, persistirHipoteses } from '@/engine/hipoteses-estrategicas'
import { gerarRetratoEstrategico, registrarClarezaGerada } from '@/engine/retrato-estrategico'
import { persistirDescobertas } from '@/engine/motor-descobertas'
import { criarPerguntaVivaSeNecessario, registrarMemoriasEmocionais } from '@/engine/relacao-engine'

export async function consolidarDiagnosticoNaEmpresa(
  empresaId: string,
  respostas: Record<string, string | null>,
): Promise<PromiseSettledResult<unknown>[]> {
  if (!respostas || Object.keys(respostas).length === 0) return []
  const interpretacoes = await interpretarRespostas(respostas)
  const hipoteses = gerarHipoteses(respostas)
  const retrato = gerarRetratoEstrategico(respostas, hipoteses, interpretacoes)
  return Promise.allSettled([
    criarPerguntaVivaSeNecessario(empresaId, respostas),
    registrarMemoriasEmocionais(empresaId, respostas),
    registrarClarezaGerada(empresaId, retrato, respostas),
    persistirHipoteses(empresaId, hipoteses, 1),
    persistirDescobertas(empresaId, respostas, 1),
  ])
}
