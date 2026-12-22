import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireUserApi } from '@/lib/authorize'
import { handleApiError } from '@/lib/api-error'
import { checarLimiteMutacao } from '@/lib/rate-limit'
import { decidir } from '@/lib/livro-decisoes'

const schema = z.object({ decisao: z.enum(['ACEITA', 'ADAPTADA', 'RECUSADA']), motivo: z.string().trim().max(500).optional() })

/** P108 — POST: o empresário decide sobre uma recomendação (uma vez). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const usuario = await requireUserApi()
    const limite = await checarLimiteMutacao(usuario.id)
    if (limite) return limite
    const parsed = schema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Dados inválidos' }, { status: 422 })
    const { id } = await params
    await decidir(usuario.empresaId, id, usuario.id, parsed.data.decisao, parsed.data.motivo)
    return NextResponse.json({ data: { ok: true } })
  } catch (err) {
    return handleApiError(err)
  }
}
