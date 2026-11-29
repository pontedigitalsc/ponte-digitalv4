/**
 * P105 / UX2 — plano com que uma conta NOVA nasce.
 *
 * Antes: sempre BASICO, que zera o assistente de IA (LIMITE_IA_DIARIO = 0);
 * liberar um Founder exigia editar o banco à mão.
 * Agora: regra explícita por variável de ambiente de SERVIDOR
 * `PLANO_INICIAL_NOVAS_CONTAS` (BASICO | PROFISSIONAL | ENTERPRISE).
 * Sem a variável, o comportamento é o de antes (BASICO). Valor inválido também
 * cai em BASICO — nunca libera recurso por engano.
 *
 * Qual plano os Founders recebem é DECISÃO DE NEGÓCIO: definir o valor no
 * ambiente da Vercel durante a fase de validação.
 */
export type PlanoInicial = 'BASICO' | 'PROFISSIONAL' | 'ENTERPRISE'

const VALIDOS: PlanoInicial[] = ['BASICO', 'PROFISSIONAL', 'ENTERPRISE']

export function resolverPlanoInicial(valor: string | undefined): PlanoInicial {
  const normalizado = valor?.trim().toUpperCase()
  return VALIDOS.includes(normalizado as PlanoInicial) ? (normalizado as PlanoInicial) : 'BASICO'
}
