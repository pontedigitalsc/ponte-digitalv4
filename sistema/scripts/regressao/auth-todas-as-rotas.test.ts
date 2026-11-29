/**
 * Regressão P106 — CLASSE de vulnerabilidade: nenhuma rota de API protegida
 * pode aceitar requisição sem identidade verificada.
 *
 * Descobre sozinho TODAS as rotas em src/app/api (uma rota nova entra no teste
 * automaticamente) e, para cada método exportado, envia:
 *   1. requisição sem cookie;
 *   2. requisição com cookie de sessão FORJADO (JWT bem-formado, assinatura falsa).
 * Rotas protegidas precisam responder 401 ou 403. Rotas públicas por desenho
 * ficam na lista ROTAS_PUBLICAS, com o motivo — qualquer adição exige revisão.
 *
 * Teste de integração (servidor rodando contra banco de TESTE):
 *   BASE_URL=http://localhost:3100 SUPABASE_PROJECT_REF=<ref> TEST_SUPABASE_ID=<uuid de usuário sintético> \
 *   node --experimental-strip-types --test scripts/regressao/auth-todas-as-rotas.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3100'
const REF = process.env.SUPABASE_PROJECT_REF ?? 'seu-projeto'
const ALVO = process.env.TEST_SUPABASE_ID ?? '00000000-0000-0000-0000-000000000000'
const RAIZ = join(process.cwd(), 'src', 'app', 'api')

/** Públicas por desenho. Formato: "MÉTODO /rota" → motivo. */
const ROTAS_PUBLICAS: Record<string, string> = {
  'POST /auth/criar-conta': 'cadastro',
  'POST /auth/reenviar-confirmacao': 'reenvio do e-mail de confirmação (conta ainda sem login)',
  'GET /conversa': 'diagnóstico anônimo (identidade opcional)',
  'POST /conversa': 'diagnóstico anônimo (identidade opcional)',
  'POST /conversa/clareza': 'diagnóstico anônimo',
  'POST /conversa/retorno': 'diagnóstico anônimo',
  'POST /conversa/finalizar': 'encerramento do diagnóstico anônimo (identidade opcional)',
  'GET /health': 'monitoramento',
  'GET /sessao/iniciar': 'início de sessão anônima',
  'POST /founder/solicitar': 'solicitação pública do programa Founder',
}

function listarRotas(dir: string): string[] {
  const saida: string[] = []
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome)
    if (statSync(caminho).isDirectory()) saida.push(...listarRotas(caminho))
    else if (nome === 'route.ts') saida.push(caminho)
  }
  return saida
}

function b64url(obj: unknown) {
  return Buffer.from(JSON.stringify(obj)).toString('base64url')
}

function cookieForjado(sub: string) {
  const agora = Math.floor(Date.now() / 1000)
  const jwt = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub, exp: agora + 3600, role: 'authenticated', aud: 'authenticated' })}.${Buffer.from('assinatura-falsa').toString('base64url')}`
  const sessao = { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: agora + 3600, refresh_token: 'falso',
    user: { id: sub, aud: 'authenticated', role: 'authenticated', email: 'x@x.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } }
  return `sb-${REF}-auth-token=base64-${Buffer.from(JSON.stringify(sessao)).toString('base64url')}`
}

const casos: Array<{ metodo: string; rota: string; url: string }> = []
for (const arquivo of listarRotas(RAIZ)) {
  const rota = '/' + relative(RAIZ, arquivo).split(sep).slice(0, -1).join('/')
  const fonte = readFileSync(arquivo, 'utf8')
  const metodos = [...fonte.matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b/g)].map((m) => m[1])
  for (const metodo of metodos) {
    if (ROTAS_PUBLICAS[`${metodo} ${rota}`]) continue
    casos.push({ metodo, rota, url: BASE_URL + '/api' + rota.replace(/\[[^\]]+\]/g, 'id-teste-p106') })
  }
}

test(`descobriu as rotas protegidas (${casos.length})`, () => {
  assert.ok(casos.length > 40, 'esperava dezenas de rotas protegidas — o diretório foi encontrado?')
})

for (const { metodo, rota, url } of casos) {
  for (const cenario of ['sem cookie', 'cookie forjado'] as const) {
    test(`${metodo} ${rota} — ${cenario} → 401/403`, async () => {
      const headers: Record<string, string> = { 'content-type': 'application/json' }
      if (cenario === 'cookie forjado') headers.cookie = cookieForjado(ALVO)
      const res = await fetch(url, { method: metodo, headers, body: metodo === 'GET' ? undefined : '{}', redirect: 'manual' })
      assert.ok([401, 403].includes(res.status), `${metodo} ${rota} (${cenario}) respondeu ${res.status}`)
    })
  }
}
