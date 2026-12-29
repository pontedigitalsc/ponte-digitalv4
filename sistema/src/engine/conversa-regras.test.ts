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

test('P109 — a tela envia o rótulo: aceito e gravado como código', () => {
  assert.deepEqual(validarResposta('empresa.momento', 'empresa.momento', selecao, 'E'), { ok: true, valor: 'estavel' })
  assert.deepEqual(validarResposta('empresa.momento', 'empresa.momento', selecao, 'E — vendas caíram'), { ok: true, valor: 'estavel — vendas caíram' })
  assert.equal(validarResposta('empresa.crescer', 'empresa.crescer', semDetalhe, 'K — x').ok, false) // detalhe continua proibido
  assert.equal(validarResposta('empresa.momento', 'empresa.momento', selecao, 'Rótulo inventado').ok, false)
})

test('P109 — "Minha situação é diferente" (outro) aceita texto livre limitado', () => {
  const comOutro = { id: 'empresa.crescer', pergunta: 'p', tipo: 'selecao', opcoes: [{ valor: 'capital', rotulo: 'K' }, { valor: 'outro', rotulo: 'Minha situação é diferente' }] } as never
  assert.deepEqual(validarResposta('empresa.crescer', 'empresa.crescer', comOutro, 'outro — Falta gente qualificada'), { ok: true, valor: 'outro — Falta gente qualificada' })
  assert.equal(validarResposta('empresa.crescer', 'empresa.crescer', comOutro, 'outro — ' + 'x'.repeat(2001)).ok, false)
  assert.equal(validarResposta('empresa.crescer', 'empresa.crescer', comOutro, 'Falta gente qualificada').ok, false) // sem a marca: recusado
  assert.equal(validarResposta('empresa.crescer', 'empresa.crescer', comOutro, 'outro').ok, true) // a opção em si continua válida
})

test('texto livre limitado; vazio recusado', () => {
  assert.equal(validarResposta('livre', 'livre', texto, 'ok').ok, true)
  assert.equal(validarResposta('livre', 'livre', texto, 'x'.repeat(2001)).ok, false)
  assert.equal(validarResposta('livre', 'livre', texto, '   ').ok, false)
})
