import { test } from 'node:test'
import assert from 'node:assert/strict'
import { concessaoFounder, diasValidacaoFounder, planoEfetivo } from './beneficio-founder.ts'

const agora = new Date('2026-12-01T12:00:00Z')

test('conta comum, sem benefício: plano contratado', () => {
  assert.equal(planoEfetivo({ plano: 'BASICO' }, agora), 'BASICO')
})

test('Founder com benefício vigente: PROFISSIONAL', () => {
  const e = { plano: 'BASICO' as const, beneficioPlano: 'PROFISSIONAL' as const, beneficioAte: new Date('2027-01-01') }
  assert.equal(planoEfetivo(e, agora), 'PROFISSIONAL')
})

test('benefício vencido volta sozinho ao contratado (sem cobrança)', () => {
  const e = { plano: 'BASICO' as const, beneficioPlano: 'PROFISSIONAL' as const, beneficioAte: new Date('2026-11-30') }
  assert.equal(planoEfetivo(e, agora), 'BASICO')
})

test('período configurável com limites seguros', () => {
  assert.equal(diasValidacaoFounder(undefined), 90)
  assert.equal(diasValidacaoFounder('60'), 60)
  assert.equal(diasValidacaoFounder('0'), 90)
  assert.equal(diasValidacaoFounder('9999'), 90)
  assert.equal(diasValidacaoFounder('abc'), 90)
})

test('concessão rastreável e sem encurtar benefício maior', () => {
  const c = concessaoFounder('sol1', 30, null, agora)
  assert.equal(c.beneficioOrigem, 'founder:sol1')
  assert.equal(c.beneficioPlano, 'PROFISSIONAL')
  assert.equal(c.beneficioAte.toISOString(), '2026-12-31T12:00:00.000Z')
  const longo = new Date('2027-06-01')
  assert.equal(concessaoFounder('sol1', 30, longo, agora).beneficioAte, longo)
})
