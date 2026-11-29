import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolverPlanoInicial } from './plano-inicial.ts'

test('UX2: sem configuração, conta nova continua BASICO (comportamento anterior)', () => {
  assert.equal(resolverPlanoInicial(undefined), 'BASICO')
  assert.equal(resolverPlanoInicial(''), 'BASICO')
})

test('UX2: valor configurado é respeitado, sem diferenciar maiúsculas', () => {
  assert.equal(resolverPlanoInicial('PROFISSIONAL'), 'PROFISSIONAL')
  assert.equal(resolverPlanoInicial(' profissional '), 'PROFISSIONAL')
})

test('UX2: valor inválido nunca libera recurso — cai em BASICO', () => {
  assert.equal(resolverPlanoInicial('PREMIUM'), 'BASICO')
  assert.equal(resolverPlanoInicial('ENTERPRISE; drop'), 'BASICO')
})
