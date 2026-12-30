import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classificarSignUp, classificarRetornoConfirmacao, destinoAposConfirmacao, destinoFalhaCode, temMarcaRecuperacao, COOKIE_RECUPERACAO, tipoConfirmacaoValido } from './cadastro-regras.ts'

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

test('P111: retorno do e-mail aceita token_hash (modelo próprio) e code (modelo padrão da Supabase)', () => {
  const q = (s: string) => classificarRetornoConfirmacao(new URLSearchParams(s))
  assert.deepEqual(q('token_hash=abc&type=email'), { acao: 'verificar_token', tokenHash: 'abc', tipo: 'email' })
  assert.deepEqual(q('token_hash=abc&type=hackeado'), { acao: 'erro', motivo: 'invalida' })
  assert.deepEqual(q('code=xyz'), { acao: 'trocar_code', code: 'xyz', tipo: 'signup' })
  assert.deepEqual(q('code=xyz&type=recovery'), { acao: 'trocar_code', code: 'xyz', tipo: 'recovery' })
  assert.deepEqual(q('error=access_denied&error_code=otp_expired'), { acao: 'erro', motivo: 'expirada' })
  assert.deepEqual(q(''), { acao: 'erro', motivo: 'invalida' })
})

test('P111.1: falha na troca do code nunca afirma "confirmado"', () => {
  const semVerificador = { name: 'AuthPKCECodeVerifierMissingError', code: 'pkce_code_verifier_not_found' }
  assert.equal(destinoFalhaCode(semVerificador), '/login?confirmacao=outro-navegador')
  assert.equal(destinoFalhaCode({ code: 'flow_state_not_found' }), '/login?confirmacao=invalida')
  assert.equal(destinoFalhaCode(null), '/login?confirmacao=invalida')
  assert.equal(destinoFalhaCode(semVerificador, 'recovery'), '/reset-password?link=outro-navegador')
  assert.equal(destinoFalhaCode({ code: 'bad_code_verifier' }, 'recovery'), '/reset-password?link=invalido')
})

test('P111.1: marca de recuperação só com o cookie exato', () => {
  assert.equal(temMarcaRecuperacao(`a=1; ${COOKIE_RECUPERACAO}=1; b=2`), true)
  assert.equal(temMarcaRecuperacao(`${COOKIE_RECUPERACAO}=0`), false)
  assert.equal(temMarcaRecuperacao(`x${COOKIE_RECUPERACAO}=1`), false)
  assert.equal(temMarcaRecuperacao(''), false)
})

test('P111.1: destino após confirmação continua sem open redirect', () => {
  assert.equal(destinoAposConfirmacao('signup', 'https://evil.example'), '/minha-empresa-hoje')
  assert.equal(destinoAposConfirmacao('signup', '//evil.example'), '/minha-empresa-hoje')
  assert.equal(destinoAposConfirmacao('signup', '/\\evil.example'), '/minha-empresa-hoje')
  assert.equal(destinoAposConfirmacao('recovery', '/dashboard'), '/reset-password/confirmar')
})
