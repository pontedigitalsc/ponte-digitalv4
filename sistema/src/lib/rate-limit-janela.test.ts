import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calcularJanela, hashChave, montarResultado } from './rate-limit-janela.ts'

test('chave guardada como hash (sem IP ou e-mail em claro) e separada por janela', () => {
  const h = hashChave('reenviar:email:ana@x.com', 60_000)
  assert.match(h, /^[0-9a-f]{64}$/)
  assert.ok(!h.includes('ana'))
  assert.notEqual(h, hashChave('reenviar:email:ana@x.com', 3_600_000))
})

test('janela fixa', () => {
  assert.deepEqual(calcularJanela(125_000, 60_000), { janela: 2, resetAt: 180_000 })
})

test('resultado: permite até o limite e bloqueia depois', () => {
  assert.equal(montarResultado(3, 3, 180_000, 125_000).allowed, true)
  const bloqueado = montarResultado(4, 3, 180_000, 125_000)
  assert.equal(bloqueado.allowed, false)
  assert.equal(bloqueado.remaining, 0)
  assert.equal(bloqueado.retryAfter, 55)
})
