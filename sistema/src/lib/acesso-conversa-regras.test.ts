import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decidirAcessoConversa } from './acesso-conversa-regras.ts'

test('conversa anônima: qualquer portador do token (o próprio visitante)', () => {
  assert.equal(decidirAcessoConversa(null, null), 'permitido')
  assert.equal(decidirAcessoConversa(null, { empresaId: 'A' }), 'permitido')
})

test('conversa vinculada: sem login não acessa', () => {
  assert.equal(decidirAcessoConversa('A', null), 'exige_login')
})

test('conversa vinculada: só a própria empresa', () => {
  assert.equal(decidirAcessoConversa('A', { empresaId: 'A' }), 'permitido')
  assert.equal(decidirAcessoConversa('A', { empresaId: 'B' }), 'proibido')
})
