import { test } from 'node:test'
import assert from 'node:assert/strict'
import { primeiroNome, comVocativo } from './saudacao'

test('primeiroNome: pega o primeiro nome e tolera vazio', () => {
  assert.equal(primeiroNome('Ana Maria Souza'), 'Ana')
  assert.equal(primeiroNome('  Ana  '), 'Ana')
  assert.equal(primeiroNome(''), '')
  assert.equal(primeiroNome(null), '')
})

test('comVocativo: sem nome, frase neutra com maiúscula', () => {
  assert.equal(comVocativo('Ana', 'sua empresa hoje'), 'Ana, sua empresa hoje')
  assert.equal(comVocativo('', 'sua empresa hoje'), 'Sua empresa hoje')
})
