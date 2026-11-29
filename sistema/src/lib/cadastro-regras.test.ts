import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classificarSignUp, destinoAposConfirmacao, tipoConfirmacaoValido } from './cadastro-regras.ts'

test('signUp: conta nova ou pendente', () => {
  assert.equal(classificarSignUp({ user: { id: 'u1', identities: [{}] } }), 'novo_ou_pendente')
})

test('signUp: e-mail já confirmado vem com identities vazio e não cria nada', () => {
  assert.equal(classificarSignUp({ user: { id: 'ofuscado', identities: [] } }), 'email_ja_confirmado')
})

test('signUp: sem usuário é falha', () => {
  assert.equal(classificarSignUp({ user: null }), 'falha')
})

test('confirmação: só tipos conhecidos', () => {
  assert.equal(tipoConfirmacaoValido('email'), true)
  assert.equal(tipoConfirmacaoValido('magic'), false)
  assert.equal(tipoConfirmacaoValido(null), false)
})

test('confirmação: destino só interno (sem open redirect)', () => {
  assert.equal(destinoAposConfirmacao('email', 'https://malicioso.com'), '/minha-empresa-hoje')
  assert.equal(destinoAposConfirmacao('email', '//malicioso.com'), '/minha-empresa-hoje')
  assert.equal(destinoAposConfirmacao('email', '/\\malicioso.com'), '/minha-empresa-hoje')
  assert.equal(destinoAposConfirmacao('email', '/meu-dia'), '/meu-dia')
  assert.equal(destinoAposConfirmacao('recovery', '/meu-dia'), '/reset-password/confirmar')
})
