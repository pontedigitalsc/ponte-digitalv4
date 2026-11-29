import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { destinoAposConfirmacao, tipoConfirmacaoValido } from '@/lib/cadastro-regras'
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
  const tokenHash = url.searchParams.get('token_hash')
  const tipo = url.searchParams.get('type')

  if (!tokenHash || !tipoConfirmacaoValido(tipo)) {
    return NextResponse.redirect(new URL('/login?confirmacao=invalida', url))
  }

  const supabase = await createSupabaseServerClient()
  const { error } = await supabase.auth.verifyOtp({ type: tipo, token_hash: tokenHash })

  if (error) {
    // sem o token nos logs
    log.warn('Link de confirmação recusado', { details: { tipo, codigo: error.code ?? error.status } })
    return NextResponse.redirect(new URL('/login?confirmacao=expirada', url))
  }

  return NextResponse.redirect(new URL(destinoAposConfirmacao(tipo, url.searchParams.get('next')), url))
}
