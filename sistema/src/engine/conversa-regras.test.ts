import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validarResposta } from './conversa-regras.ts'

const selecao = { id: 'empresa.momento', pergunta: 'p', tipo: 'selecao', permiteDetalhe: true, opcoes: [{ valor: 'crescendo', rotulo: 'C' }, { valor: 'estavel', rotulo: 'E' }] } as never
const semDetalhe = { id: 'empresa.crescer', pergunta: 'p', tipo: 'selecao', opcoes: [{ valor: 'capital', rotulo: 'K' }] } as never
const texto = { id: 'livre', pergunta: 'p', tipo: 'texto' } as never

test('só a pergunta pendente', () => {
  assert.equal(validarResposta('empresa.momento', 'empresa.momento', selecao, 'estavel').ok, true)
  assert.equal(validarResposta('empresa.momento', 'empresa.crescer', semDetalhe, 'capital').ok, false) // pular etapa
  assert.equal(validarResposta('empresa.momento', '__proto__', null, 'x').ok, false) // chave injetada
})

test('seleção só com opção existente; detalhe só onde permitido e limitado', () => {
  assert.equal(validarResposta('empresa.momento', 'empresa.momento', selecao, '<script>x</script>').ok, false)
  assert.deepEqual(validarResposta('empresa.momento', 'empresa.momento', selecao, 'estavel — vendas caíram'), { ok: true, valor: 'estavel — vendas caíram' })
  assert.equal(validarResposta('empresa.crescer', 'empresa.crescer', semDetalhe, 'capital — x').ok, false)
  assert.equal(validarResposta('empresa.momento', 'empresa.momento', selecao, 'estavel — ' + 'x'.repeat(600)).ok, false)
})

test('texto livre limitado; vazio recusado', () => {
  assert.equal(validarResposta('livre', 'livre', texto, 'ok').ok, true)
  assert.equal(validarResposta('livre', 'livre', texto, 'x'.repeat(2001)).ok, false)
  assert.equal(validarResposta('livre', 'livre', texto, '   ').ok, false)
})
