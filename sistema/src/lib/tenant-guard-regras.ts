/**
 * Regras puras do guard de isolamento multiempresa (P105 / C2).
 * Sem dependências — testável com `node --test` sem banco.
 * Usado por `prisma-tenant-safe.ts`.
 */

// P105 / C2 — o campo que identifica a empresa NÃO tem o mesmo nome em todos
// os modelos. `Event` e `DeadLetter` usam `tenantId` (FK para Empresa). Antes,
// o guard procurava sempre `empresaId` e, em produção, rejeitava 100% das
// gravações e leituras de eventos — o motor de eventos ficava mudo (0 registros).
// A proteção continua igual: a query precisa filtrar pela empresa, só que pelo
// campo certo de cada modelo.
const CAMPO_TENANT_POR_MODELO: Partial<Record<string, string>> = {
  event: 'tenantId',
  deadLetter: 'tenantId',
}

export function campoTenantDoModelo(modeloLower: string): string {
  return CAMPO_TENANT_POR_MODELO[modeloLower] ?? 'empresaId'
}

export function temEmpresaIdNoWhere(args: unknown, campo = 'empresaId'): boolean {
  if (!args || typeof args !== 'object') return false
  const where = (args as { where?: unknown }).where
  if (!where || typeof where !== 'object') return false

  // campo de tenant direto, ou dentro de um AND (uso comum em filtros compostos)
  if (campo in where) return true

  const whereObj = where as Record<string, unknown>
  if (Array.isArray(whereObj.AND)) {
    return whereObj.AND.some((c) => c && typeof c === 'object' && campo in c)
  }
  if (Array.isArray(whereObj.OR)) {
    // OR sozinho não garante isolamento — precisa estar dentro de um AND com empresaId
    return false
  }

  return false
}

/**
 * Verifica empresaId em operações de criação — diferente de leitura/update/
 * delete, aqui o campo relevante é `data`, não `where`. Esta checagem não
 * existia até agora: todo `create()` dos services sempre incluiu empresaId
 * manualmente, mas isso era disciplina do desenvolvedor, não garantia
 * estrutural — exatamente o tipo de lacuna que este arquivo existe para
 * fechar. `createMany` usa `data` como array, precisa checar cada item.
 */
export function temEmpresaIdNoData(args: unknown, campo = 'empresaId'): boolean {
  if (!args || typeof args !== 'object') return false
  const data = (args as { data?: unknown }).data
  if (!data) return false

  if (Array.isArray(data)) {
    // createMany — todos os itens precisam ter o campo de tenant, um esquecido já é risco
    return data.length > 0 && data.every((item) => item && typeof item === 'object' && campo in item)
  }

  return typeof data === 'object' && campo in data
}
