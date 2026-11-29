/**
 * Regressão P105 / C1 — cookie de sessão forjado NÃO pode autenticar.
 *
 * Teste de integração: exige o servidor rodando contra um banco de TESTE
 * (nunca produção) com um usuário sintético cujo supabaseId seja conhecido.
 *
 *   BASE_URL=http://localhost:3100 \
 *   SUPABASE_PROJECT_REF=seu-projeto \
 *   TEST_SUPABASE_ID=11111111-1111-1111-1111-111111111111 \
 *   node --experimental-strip-types --test scripts/regressao/auth-cookie-forjado.test.ts
 *
 * Antes da correção: /api/clientes devolvia 200 com os dados da empresa e
 * /dashboard abria. Depois: 401 na API e redirecionamento para /login.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3100'
const REF = process.env.SUPABASE_PROJECT_REF ?? 'seu-projeto'
const ALVO = process.env.TEST_SUPABASE_ID

function b64url(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj)).toString('base64url')
}

function cookieForjado(sub: string): string {
  const agora = Math.floor(Date.now() / 1000)
  const jwt = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub, exp: agora + 3600, role: 'authenticated', aud: 'authenticated' })}.${Buffer.from('assinatura-falsa').toString('base64url')}`
  const sessao = {
    access_token: jwt,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: agora + 3600,
    refresh_token: 'falso',
    user: { id: sub, aud: 'authenticated', role: 'authenticated', email: 'x@x.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  }
  return `sb-${REF}-auth-token=base64-${Buffer.from(JSON.stringify(sessao)).toString('base64url')}`
}

test('API protegida rejeita cookie forjado (401)', { skip: !ALVO && 'defina TEST_SUPABASE_ID' }, async () => {
  const res = await fetch(`${BASE_URL}/api/clientes`, { headers: { cookie: cookieForjado(ALVO!) } })
  assert.equal(res.status, 401, `esperado 401, recebido ${res.status}`)
})

test('página protegida redireciona para /login com cookie forjado', { skip: !ALVO && 'defina TEST_SUPABASE_ID' }, async () => {
  const res = await fetch(`${BASE_URL}/dashboard`, { headers: { cookie: cookieForjado(ALVO!) }, redirect: 'manual' })
  assert.ok([302, 307, 308].includes(res.status), `esperado redirecionamento, recebido ${res.status}`)
  assert.match(res.headers.get('location') ?? '', /\/login/)
})
