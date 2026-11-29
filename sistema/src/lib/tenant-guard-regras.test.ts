import { test } from 'node:test'
import assert from 'node:assert/strict'
import { campoTenantDoModelo, temEmpresaIdNoWhere, temEmpresaIdNoData } from './tenant-guard-regras.ts'

// Regressão P105 / C2: eventos usam tenantId; antes o guard exigia empresaId
// e rejeitava 100% das gravações de eventos em produção.

test('C2: Event e DeadLetter usam tenantId; demais modelos usam empresaId', () => {
  assert.equal(campoTenantDoModelo('event'), 'tenantId')
  assert.equal(campoTenantDoModelo('deadLetter'), 'tenantId')
  assert.equal(campoTenantDoModelo('cliente'), 'empresaId')
})

test('C2: create de evento com tenantId é aceito', () => {
  const args = { data: { eventType: 'x', tenantId: 'emp_a' } }
  assert.equal(temEmpresaIdNoData(args, campoTenantDoModelo('event')), true)
})

test('C2: create de evento SEM tenantId continua barrado (isolamento não enfraquece)', () => {
  const args = { data: { eventType: 'x', correlationId: 'c1' } }
  assert.equal(temEmpresaIdNoData(args, campoTenantDoModelo('event')), false)
})

test('C2: leitura de eventos só por correlationId continua barrada', () => {
  assert.equal(temEmpresaIdNoWhere({ where: { correlationId: 'c1' } }, 'tenantId'), false)
  assert.equal(temEmpresaIdNoWhere({ where: { tenantId: 'emp_a', correlationId: 'c1' } }, 'tenantId'), true)
})

test('guard: empresaId dentro de AND é aceito; OR sozinho não', () => {
  assert.equal(temEmpresaIdNoWhere({ where: { AND: [{ empresaId: 'a' }, { status: 'x' }] } }), true)
  assert.equal(temEmpresaIdNoWhere({ where: { OR: [{ empresaId: 'a' }, { empresaId: 'b' }] } }), false)
})

test('guard: createMany exige o campo em todos os itens', () => {
  assert.equal(temEmpresaIdNoData({ data: [{ empresaId: 'a' }, { empresaId: 'a' }] }), true)
  assert.equal(temEmpresaIdNoData({ data: [{ empresaId: 'a' }, { nome: 'sem' }] }), false)
  assert.equal(temEmpresaIdNoData({ data: [] }), false)
})
