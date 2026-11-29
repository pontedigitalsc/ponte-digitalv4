import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePlataforma } from '@/lib/authorize'
import { ajustarBeneficioFounder } from '@/services/founder-operacoes.service'
import { handleApiError } from '@/lib/api-error'

const schema = z.object({ acao: z.enum(['revogar', 'reativar']), motivo: z.string().trim().min(3).max(300) })

/** P107 — revogar ou reativar o benefício Founder (só a plataforma; rastreado). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const usuario = await requirePlataforma('FOUNDER_MANAGE_PLATFORM')
    const { id } = await params
    const parsed = schema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) return NextResponse.json({ error: 'Dados inválidos.', detalhes: parsed.error.flatten().fieldErrors }, { status: 422 })
    const r = await ajustarBeneficioFounder(id, parsed.data.acao, parsed.data.motivo, { id: usuario.id, email: usuario.email })
    return NextResponse.json({ data: { beneficioAte: r.beneficioAte.toISOString() } })
  } catch (err) {
    return handleApiError(err)
  }
}
