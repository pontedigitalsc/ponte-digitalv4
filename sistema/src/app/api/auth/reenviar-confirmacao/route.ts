import { NextRequest, NextResponse } from 'next/server'
import { ipDoCliente } from '@/lib/ip-cliente'
import { z } from 'zod'
import { createClient } from '@supabase/supabase-js'
import { handleApiError } from '@/lib/api-error'
import { assertRateLimit } from '@/lib/rate-limit'
import { createLogger } from '@/lib/logger'
import { MENSAGEM_CONFIRMACAO_GENERICA } from '@/lib/cadastro-regras'

const log = createLogger('api', 'reenviar-confirmacao')
const schema = z.object({ email: z.string().trim().toLowerCase().email().max(254) })

/**
 * P106-D — reenvia o link de confirmação. Resposta SEMPRE igual (não revela se o
 * e-mail existe ou se já foi confirmado). Limitado por IP e por e-mail; o
 * Supabase Auth aplica ainda o próprio limite de envio de e-mails.
 */
export async function POST(request: NextRequest) {
  try {
    const ip = ipDoCliente(request.headers)
    await assertRateLimit(`reenviar-confirmacao:ip:${ip}`, 'CRIAR_CONTA')

    const parsed = schema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 422 })
    const { email } = parsed.data
    await assertRateLimit(`reenviar-confirmacao:email:${email}`, 'CRIAR_CONTA')

    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { error } = await supabase.auth.resend({ type: 'signup', email })
    if (error) log.warn('Reenvio recusado pelo Supabase', { details: { codigo: error.code ?? error.status } })

    return NextResponse.json({ data: { mensagem: MENSAGEM_CONFIRMACAO_GENERICA } })
  } catch (err) {
    return handleApiError(err)
  }
}
