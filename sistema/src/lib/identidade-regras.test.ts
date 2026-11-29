import { test } from 'node:test'
import assert from 'node:assert/strict'
import { usuarioPodeAcessar } from './identidade-regras.ts'

// Regressão P106: ativo/deletedAt existiam no banco e nenhuma camada os verificava.

test('P106: usuário ativo de empresa ativa acessa', () => {
  assert.equal(usuarioPodeAcessar({ ativo: true, deletedAt: null, empresa: { deletedAt: null } }), true)
})

test('P106: usuário inexistente, desativado ou excluído não acessa', () => {
  assert.equal(usuarioPodeAcessar(null), false)
  assert.equal(usuarioPodeAcessar({ ativo: false }), false)
  assert.equal(usuarioPodeAcessar({ ativo: true, deletedAt: new Date() }), false)
})

test('P106: usuário de empresa excluída não acessa', () => {
  assert.equal(usuarioPodeAcessar({ ativo: true, deletedAt: null, empresa: { deletedAt: '2026-11-01T00:00:00Z' } }), false)
})
