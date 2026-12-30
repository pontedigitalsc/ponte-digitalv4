import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { classificarRetornoConfirmacao, destinoAposConfirmacao, destinoFalhaCode, COOKIE_RECUPERACAO, DURACAO_RECUPERACAO_S, type TipoConfirmacao } from '@/lib/cadastro-regras'
import { createLogger } from '@/lib/logger'

const log = createLogger('api', 'auth-confirmar')

/**
 * P106-D — destino dos links de e-mail do Supabase (confirmação de cadastro e
 * recuperação de senha). Os modelos de e-mail no painel do Supabase devem apontar
 * para: {{ .SiteURL }}/auth/confirmar?token_hash={{ .TokenHash }}&type=<tipo>
 * O token é verificado no servidor; funciona mesmo abrindo o link em outro
 * navegador ou aparelho. Link vencido ou já usado volta ao login com aviso.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl
  const retorno = classificarRetornoConfirmacao(url.searchParams)
  if (retorno.acao === 'erro') {
    // P111.1 — falha num link de recuperação volta para a tela de recuperação
    const destino = url.searchParams.get('type') === 'recovery' ? '/reset-password?link=invalido' : `/login?confirmacao=${retorno.motivo}`
    return NextResponse.redirect(new URL(destino, url))
  }
  const supabase = await createSupabaseServerClient()

  if (retorno.acao === 'trocar_code') {
    // P111 — modelo padrão da Supabase (?code=). O e-mail já foi confirmado pela
    // Supabase; sem a sessão (outro navegador/aparelho), a pessoa só precisa entrar.
    const { error } = await supabase.auth.exchangeCodeForSession(retorno.code)
    if (error) {
      log.warn('Code de confirmação sem sessão', { details: { tipo: retorno.tipo, codigo: error.code ?? error.status } })
      return NextResponse.redirect(new URL(destinoFalhaCode(error, retorno.tipo), url))
    }
    return redirecionarAposConfirmacao(retorno.tipo, url)
  }

  const { error } = await supabase.auth.verifyOtp({ type: retorno.tipo, token_hash: retorno.tokenHash })
  if (error) {
    // sem o token nos logs
    log.warn('Link de confirmação recusado', { details: { tipo: retorno.tipo, codigo: error.code ?? error.status } })
    return NextResponse.redirect(new URL(retorno.tipo === 'recovery' ? '/reset-password?link=invalido' : '/login?confirmacao=expirada', url))
  }
  return redirecionarAposConfirmacao(retorno.tipo, url)
}

/** P111.1 — destino validado (sem open redirect) e, só na recuperação, a marca de 15 min. */
function redirecionarAposConfirmacao(tipo: TipoConfirmacao, url: URL) {
  const resposta = NextResponse.redirect(new URL(destinoAposConfirmacao(tipo, url.searchParams.get('next')), url))
  if (tipo === 'recovery') {
    resposta.cookies.set(COOKIE_RECUPERACAO, '1', {
      path: '/reset-password', maxAge: DURACAO_RECUPERACAO_S, sameSite: 'lax', secure: url.protocol === 'https:',
    })
  }
  return resposta
}
