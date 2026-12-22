import { NextResponse } from 'next/server'
import { requireUserApi } from '@/lib/authorize'
import { handleApiError } from '@/lib/api-error'
import { livroDaEmpresa } from '@/lib/livro-decisoes'

/** P108 — GET: o Livro de Decisões da própria empresa. */
export async function GET() {
  try {
    const usuario = await requireUserApi()
    return NextResponse.json({ data: await livroDaEmpresa(usuario.empresaId) })
  } catch (err) {
    return handleApiError(err)
  }
}
