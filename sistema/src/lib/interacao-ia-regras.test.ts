import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estadoFinal, operacaoValida, referenciasDoContexto, respostaIntegra } from './interacao-ia-regras.ts'

const base = { abriuStream: true, recebeuTexto: true, erroNoMeio: false, cancelado: false }

test('só a geração completa vira CONCLUIDA', () => {
  assert.equal(estadoFinal(base), 'CONCLUIDA')
  assert.equal(respostaIntegra('CONCLUIDA'), true)
})

test('incompletas nunca são concluídas', () => {
  assert.equal(estadoFinal({ ...base, cancelado: true }), 'INTERROMPIDA')
  assert.equal(estadoFinal({ ...base, erroNoMeio: true }), 'INTERROMPIDA')
  assert.equal(estadoFinal({ ...base, erroNoMeio: true, recebeuTexto: false }), 'FALHA_PROVEDOR')
  assert.equal(estadoFinal({ ...base, abriuStream: false, recebeuTexto: false }), 'FALHA_PROVEDOR')
  assert.equal(estadoFinal({ ...base, recebeuTexto: false }), 'VAZIA')
  for (const e of ['INTERROMPIDA', 'FALHA_PROVEDOR', 'VAZIA', 'INICIADA']) assert.equal(respostaIntegra(e), false)
})

test('operação do navegador só como UUID', () => {
  assert.equal(operacaoValida('3F2A9C1E-5B7D-4E8A-9C21-7D4E5F6A8B90'), '3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90')
  assert.equal(operacaoValida("'; drop table"), null)
  assert.equal(operacaoValida(null), null)
})

test('proveniência guarda nomes dos campos, nunca valores', () => {
  const r = referenciasDoContexto({ faturamento: 120000, nicho: 'serralheria', vazio: null, lista: [] }, { raciocinio: 'PRECO' })
  assert.deepEqual(r.camposDoContexto, ['faturamento', 'nicho'])
  assert.ok(!JSON.stringify(r).includes('120000'))
})
