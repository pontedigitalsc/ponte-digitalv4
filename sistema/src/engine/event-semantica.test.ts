import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  categoriaDoEvento, chaveIdempotencia, classificarFalha, proximaTentativaEm, resumirPayloadParaFalha, MAX_TENTATIVAS_DLQ,
} from './event-semantica.ts'

test('categorias: domínio, interação e operacional não se confundem', () => {
  assert.equal(categoriaDoEvento('DiagnosticoConcluido'), 'DOMINIO')
  assert.equal(categoriaDoEvento('DecisaoTomada'), 'DOMINIO')
  assert.equal(categoriaDoEvento('PainelConsultado'), 'INTERACAO')
  assert.equal(categoriaDoEvento('CicloCognitivoEtapa'), 'OPERACIONAL')
  assert.equal(categoriaDoEvento('NivelAtivacaoCalculado'), 'OPERACIONAL')
})

test('chaves: mesma operação → mesma chave; operações distintas → chaves distintas', () => {
  assert.equal(chaveIdempotencia.diagnosticoConcluido('c1'), chaveIdempotencia.diagnosticoConcluido('c1'))
  assert.notEqual(chaveIdempotencia.diagnosticoConcluido('c1'), chaveIdempotencia.diagnosticoConcluido('c2'))
  assert.notEqual(chaveIdempotencia.derivado('X', 'e1'), chaveIdempotencia.derivado('Y', 'e1'))
})

test('interação agregada por dia; rotina semanal pela semana ISO', () => {
  const seg = new Date('2026-11-30T10:00:00Z')
  const dom = new Date('2026-12-06T22:00:00Z')
  assert.equal(chaveIdempotencia.painelConsultado(seg), chaveIdempotencia.painelConsultado(new Date('2026-11-30T23:59:00Z')))
  assert.notEqual(chaveIdempotencia.painelConsultado(seg), chaveIdempotencia.painelConsultado(dom))
  assert.equal(chaveIdempotencia.rotinaSemanal(seg), chaveIdempotencia.rotinaSemanal(dom))
  assert.equal(chaveIdempotencia.rotinaSemanal(seg), 'rotina-semanal:2026-W49')
})

test('falhas: temporária tenta até o limite; permanente é terminal', () => {
  const agora = new Date('2026-12-01T00:00:00Z')
  assert.equal(classificarFalha('Error', 'connect ETIMEDOUT 10.0.0.1'), 'TEMPORARIA')
  assert.equal(classificarFalha('PrismaClientKnownRequestError', 'P2034 write conflict'), 'TEMPORARIA')
  assert.equal(classificarFalha('TypeError', "Cannot read properties of undefined"), 'PERMANENTE')
  assert.equal(proximaTentativaEm('TEMPORARIA', 0, agora)?.toISOString(), '2026-12-01T00:01:00.000Z')
  assert.equal(proximaTentativaEm('TEMPORARIA', MAX_TENTATIVAS_DLQ, agora), null)
  assert.equal(proximaTentativaEm('PERMANENTE', 0, agora), null)
})

test('registro de falha não carrega dados do negócio', () => {
  const r = resumirPayloadParaFalha({ contexto: { faturamento: 100000 }, tipo: 'X', email: 'a@b.com' }) as Record<string, unknown>
  assert.equal(r.tipo, 'X')
  assert.equal(r.contexto, undefined)
  assert.equal(r.email, undefined)
})
