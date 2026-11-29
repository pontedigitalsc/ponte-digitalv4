import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ipDoCliente } from './ip-cliente.ts'

test('prefere o cabeçalho da Vercel e usa só o primeiro IP da lista', () => {
  assert.equal(ipDoCliente(new Headers({ 'x-vercel-forwarded-for': '1.1.1.1, 9.9.9.9', 'x-forwarded-for': '2.2.2.2' })), '1.1.1.1')
  assert.equal(ipDoCliente(new Headers({ 'x-forwarded-for': '3.3.3.3, 10.0.0.1' })), '3.3.3.3')
  assert.equal(ipDoCliente(new Headers()), 'desconhecido')
})
