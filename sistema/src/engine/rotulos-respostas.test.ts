import { test } from 'node:test'
import assert from 'node:assert/strict'
import { indexarRotulos, rotularResposta } from './rotulos-respostas.ts'

// Regressão P105 / UX1: o empresário via "depende_de_mim" e "mes" nas devolutivas.

const indice = indexarRotulos([
  { id: 'empresa.momento', opcoes: [
    { valor: 'crescendo_rapido', rotulo: 'Está crescendo mais rápido do que consigo organizar' },
    { valor: 'depende_de_mim', rotulo: 'Depende muito de mim para funcionar' },
  ] },
  { id: 'rotina.cabeca', opcoes: [{ valor: 'mes', rotulo: 'Como vai ser o próximo mês' }, { valor: 'equipe', rotulo: 'A equipe' }] },
  { id: 'empresa.clientes' },
])

test('UX1: código interno vira o rótulo da opção', () => {
  assert.equal(rotularResposta(indice, 'empresa.momento', 'depende_de_mim'), 'Depende muito de mim para funcionar')
  assert.equal(rotularResposta(indice, 'rotina.cabeca', 'mes'), 'Como vai ser o próximo mês')
})

test('UX1: resposta digitada livremente volta como veio', () => {
  assert.equal(rotularResposta(indice, 'empresa.clientes', 'O atendimento rápido'), 'O atendimento rápido')
  assert.equal(rotularResposta(indice, 'empresa.momento', 'Outra coisa, explico depois'), 'Outra coisa, explico depois')
})

test('P109: código com detalhe vira rótulo + detalhe; "outro" vira o texto digitado', () => {
  assert.equal(rotularResposta(indice, 'empresa.momento', 'depende_de_mim — prazo me tira o sono'), 'Depende muito de mim para funcionar — prazo me tira o sono')
  assert.equal(rotularResposta(indice, 'empresa.momento', 'outro — Estou abrindo uma filial'), 'Estou abrindo uma filial')
  assert.equal(rotularResposta(indice, 'empresa.momento', 'inventado — x'), 'inventado — x')
})

test('UX1: múltipla escolha só é traduzida quando todas as partes são códigos', () => {
  assert.equal(rotularResposta(indice, 'rotina.cabeca', 'mes,equipe'), 'Como vai ser o próximo mês; A equipe')
  assert.equal(rotularResposta(indice, 'rotina.cabeca', 'mes, e outras coisas'), 'mes, e outras coisas')
})
