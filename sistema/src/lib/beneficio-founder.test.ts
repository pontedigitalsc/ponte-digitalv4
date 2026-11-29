import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ajusteBeneficio, concessaoFounder, diasValidacaoFounder, mensagemFimValidacao, planoEfetivo, situacaoBeneficio } from './beneficio-founder.ts'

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

test('situação: aviso nos últimos 7 dias; encerrado sem perder plano contratado', () => {
  const e = (ate: string) => ({ plano: 'BASICO' as const, beneficioPlano: 'PROFISSIONAL' as const, beneficioAte: new Date(ate) })
  assert.deepEqual(situacaoBeneficio({ plano: 'BASICO' }, agora), { situacao: 'sem_beneficio' })
  const s1 = situacaoBeneficio(e('2026-12-05T12:00:00Z'), agora)
  assert.equal(s1.situacao, 'ativo'); assert.equal(s1.situacao === 'ativo' && s1.avisarFim, true)
  assert.equal(situacaoBeneficio(e('2026-11-30T12:00:00Z'), agora).situacao, 'encerrado')
  assert.match(mensagemFimValidacao(new Date('2026-11-30T12:00:00Z')), /30\/11\/2026.*continua guardado.*nada é cobrado/)
})

test('revogar encerra agora; reativar dá novo período; vencido volta ao contratado', () => {
  const rev = ajusteBeneficio('revogar', 's1', 90, agora)
  assert.equal(planoEfetivo({ plano: 'BASICO', beneficioPlano: 'PROFISSIONAL', ...rev }, agora), 'BASICO')
  const rea = ajusteBeneficio('reativar', 's1', 30, agora)
  assert.equal(planoEfetivo({ plano: 'BASICO', ...rea }, agora), 'PROFISSIONAL')
  // mudança legítima de plano contratado durante a vigência é preservada ao fim
  assert.equal(planoEfetivo({ plano: 'ENTERPRISE', beneficioPlano: 'PROFISSIONAL', beneficioAte: new Date('2026-11-01') }, agora), 'ENTERPRISE')
})

test('contratou ENTERPRISE durante a validação: benefício PROFISSIONAL não rebaixa', () => {
  assert.equal(planoEfetivo({ plano: 'ENTERPRISE', beneficioPlano: 'PROFISSIONAL', beneficioAte: new Date('2027-01-01') }, agora), 'ENTERPRISE')
})
