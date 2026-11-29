import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decidirGravacao, desatualizado, proximaPergunta, valorAceito, type AtributoAtual } from './contexto-empresa-regras.ts'

const agora = new Date('2026-12-01T00:00:00Z')
const at = (o: Partial<AtributoAtual> = {}): AtributoAtual => ({ valor: 'serralheria', origem: 'DECLARADO', confirmadoEm: null, registradoEm: new Date('2026-11-01'), ...o })

test('primeiro registro grava; declarado corrige qualquer coisa (com histórico)', () => {
  assert.deepEqual(decidirGravacao(null, { valor: 'x', origem: 'INFERIDO' }), { acao: 'gravar', substitui: false })
  assert.deepEqual(decidirGravacao(at({ origem: 'INFERIDO' }), { valor: 'vidracaria', origem: 'DECLARADO' }), { acao: 'gravar', substitui: true })
  assert.deepEqual(decidirGravacao(at(), { valor: 'vidracaria', origem: 'DECLARADO' }), { acao: 'gravar', substitui: true })
})

test('inferido não sobrescreve declarado: diverge → contradição', () => {
  assert.deepEqual(decidirGravacao(at(), { valor: 'marcenaria', origem: 'INFERIDO' }), { acao: 'contradicao' })
  assert.deepEqual(decidirGravacao(at({ origem: 'INFERIDO', confirmadoEm: new Date() }), { valor: 'outro', origem: 'INFERIDO' }), { acao: 'contradicao' })
  assert.equal(decidirGravacao(at(), { valor: 'serralheria', origem: 'INFERIDO' }).acao, 'ignorar')
})

test('importado não sobrepõe declarado', () => {
  assert.equal(decidirGravacao(at(), { valor: 'outro', origem: 'IMPORTADO' }).acao, 'ignorar')
})

test('valores controlados e desconhecido explícito', () => {
  assert.equal(valorAceito('faixaColaboradores', '2_a_5'), true)
  assert.equal(valorAceito('faixaColaboradores', '7'), false)
  assert.equal(valorAceito('nicho', null), true)
})

test('desatualizado pelo prazo da chave', () => {
  assert.equal(desatualizado('objetivoAtual', at({ registradoEm: new Date('2026-01-01') }), agora), true)
  assert.equal(desatualizado('nicho', at({ registradoEm: new Date('2026-01-01') }), agora), false)
})

test('coleta progressiva: uma pergunta, só do que é relevante e falta', () => {
  assert.equal(proximaPergunta(['nicho', 'tipoCliente'], {}, agora)?.chave, 'nicho')
  assert.equal(proximaPergunta(['nicho', 'tipoCliente'], { nicho: at() }, agora)?.chave, 'tipoCliente')
  assert.equal(proximaPergunta(['nicho'], { nicho: at({ valor: null }) }, agora), null) // "não sei" não é repetido
  assert.equal(proximaPergunta(['nicho'], { nicho: { ...at(), contestado: true } }, agora)?.motivo, 'contradicao')
  assert.equal(proximaPergunta([], {}, agora), null)
})
