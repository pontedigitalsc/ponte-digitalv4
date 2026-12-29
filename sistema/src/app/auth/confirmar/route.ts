import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { classificarRetornoConfirmacao, destinoAposConfirmacao } from '@/lib/cadastro-regras'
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
    return NextResponse.redirect(new URL(`/login?confirmacao=${retorno.motivo}`, url))
  }
  const supabase = await createSupabaseServerClient()

  if (retorno.acao === 'trocar_code') {
    // P111 — modelo padrão da Supabase (?code=). O e-mail já foi confirmado pela
    // Supabase; sem a sessão (outro navegador/aparelho), a pessoa só precisa entrar.
    const { error } = await supabase.auth.exchangeCodeForSession(retorno.code)
    if (error) {
      log.warn('Code de confirmação sem sessão', { details: { tipo: retorno.tipo, codigo: error.code ?? error.status } })
      return NextResponse.redirect(new URL('/login?confirmacao=confirmada', url))
    }
    return NextResponse.redirect(new URL(destinoAposConfirmacao(retorno.tipo, url.searchParams.get('next')), url))
  }

  const { error } = await supabase.auth.verifyOtp({ type: retorno.tipo, token_hash: retorno.tokenHash })
  if (error) {
    // sem o token nos logs
    log.warn('Link de confirmação recusado', { details: { tipo: retorno.tipo, codigo: error.code ?? error.status } })
    return NextResponse.redirect(new URL('/login?confirmacao=expirada', url))
  }
  return NextResponse.redirect(new URL(destinoAposConfirmacao(retorno.tipo, url.searchParams.get('next')), url))
}
