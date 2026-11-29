import { prisma } from './prisma'
import { InternalApplicationError } from './app-errors'
import { createLogger } from './logger'
import { campoTenantDoModelo, temEmpresaIdNoWhere, temEmpresaIdNoData } from './tenant-guard-regras'

const log = createLogger('db', 'prisma-tenant-safe')

/**
 * ─── CLIENTE PRISMA SEGURO PARA MULTI-TENANT ─────────────────────────────────
 *
 * Por que este arquivo existe:
 * O isolamento entre empresas hoje depende de cada service lembrar de incluir
 * `empresaId` no `where` de toda query. Isso funciona, mas é uma garantia
 * humana, não estrutural — um único `findMany` esquecido vaza dados entre
 * tenants.
 *
 * Este wrapper não substitui o cuidado nos services (que devem continuar
 * passando `empresaId` explicitamente), mas adiciona uma segunda camada:
 * em ambiente de desenvolvimento, qualquer query nos modelos multi-tenant
 * que não inclua `empresaId` no `where` lança erro imediatamente, em vez
 * de silenciosamente retornar dados de todas as empresas.
 *
 * Em produção, a query é REJEITADA (erro lançado) e o risco é logado.
 * (Comentário corrigido na P105: a versão anterior dizia "logado, não
 * lançado", mas o código sempre lançou em produção — foi isso que silenciou
 * o motor de eventos.)
 *
 * Modelos cobertos: todos os que têm empresaId como campo direto.
 * Modelos como Contato e EtapaImplantacao são protegidos indiretamente
 * pelo filtro na entidade pai (Cliente/Implantacao) e por isso NÃO são
 * listados abaixo — eles não possuem coluna empresaId própria, então o
 * guard os deixaria-lo bloquearia de forma falsa (aviso de risco sempre).
 */

const MODELOS_MULTI_TENANT = [
  'lead',
  'cliente',
  'tarefa',
  'implantacao',
  'transacao',
  'usuario',
  'historico', // empresaId é opcional neste modelo (ver nota abaixo)
  'historicoSinal',
  'configuracaoEmpresa',
  'evidencia',
  'hipotese',
  'memoriaCognitiva',
  'acaoCognitiva',
  'eventoAtivacao',
  'outcome',
  'conhecimentoValidado',
  'feedbackAcao',
  'conversa',
  'identidadeDigital',
  'conversaHistorico',
  'aprendizado',
  'anotacao',
  'tag',
  'onboardingDecisao',
  'decisaoSinal',
  'empresaUsuario',
  'event',
  'eventSubscription',
  'deadLetter',
] as const

type ModeloMultiTenant = (typeof MODELOS_MULTI_TENANT)[number]

// Alguns modelos multi-tenant têm empresaId opcional no schema
// (`empresaId String?`). Foram decisões de design para permitir
// registros sem vínculo direto de empresa em casos específicos.
// Para não gerar falso-positivo nestes modelos, o guard abaixo não
// bloqueia queries sem empresaId neles — mas para os demais modelos
// (onde empresaId é obrigatório), a ausência continua sendo tratada
// como risco real.
const MODELOS_COM_EMPRESA_ID_OPCIONAL: ModeloMultiTenant[] = ['historico', 'conversa']


/**
 * Cliente Prisma estendido com verificação de empresaId.
 * Use este client (`prismaSeguro`) em qualquer service novo, no lugar de
 * importar `prisma` diretamente, para queries nos modelos multi-tenant.
 */
export const prismaSeguro = prisma.$extends({
  name: 'tenant-isolation-guard',
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        const modeloLower = model.charAt(0).toLowerCase() + model.slice(1)

        const ehModeloProtegido = MODELOS_MULTI_TENANT.includes(modeloLower as ModeloMultiTenant)
        const ehModeloComExcecao = MODELOS_COM_EMPRESA_ID_OPCIONAL.includes(modeloLower as ModeloMultiTenant)

        const ehOperacaoDeLeituraOuEscrita = [
          'findMany', 'findFirst', 'update', 'updateMany', 'delete', 'deleteMany', 'count',
        ].includes(operation)
        const ehOperacaoDeCriacao = ['create', 'createMany'].includes(operation)

        // findUnique é exceção: busca por ID único, validação de empresaId
        // deve acontecer depois, no service (comparando o resultado.empresaId)
        if (ehModeloProtegido && !ehModeloComExcecao) {
          const campo = campoTenantDoModelo(modeloLower)
          if (ehOperacaoDeLeituraOuEscrita && !temEmpresaIdNoWhere(args, campo)) {
            avisarRisco(operation, model, args)
          }
          if (ehOperacaoDeCriacao && !temEmpresaIdNoData(args, campo)) {
            avisarRisco(operation, model, args)
          }
        }

        return query(args)
      },
    },
  },
})

function avisarRisco(operation: string, model: string, args: unknown): void {
  const mensagem = `[tenant-isolation-guard] Query "${operation}" no modelo "${model}" foi feita sem "empresaId". Risco de vazamento entre empresas.`

  if (process.env.NODE_ENV === 'development') {
    throw new InternalApplicationError(mensagem)
  } else if (process.env.NODE_ENV === 'production') {
    log.error('Risco de vazamento entre empresas — query bloqueada', { details: { model, operation } })
    throw new InternalApplicationError('Consulta rejeitada por segurança: empresaId não especificado.')
  } else {
    log.error('Risco de vazamento entre empresas', { details: { model, operation } })
  }
}
