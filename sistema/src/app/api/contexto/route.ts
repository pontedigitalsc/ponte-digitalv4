import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireUserApi } from '@/lib/authorize'
import { handleApiError } from '@/lib/api-error'
import { checarLimiteMutacao } from '@/lib/rate-limit'
import { obterContexto, registrarAtributo } from '@/lib/contexto-empresa'
import { chaveValida, proximaPergunta, type ChaveContexto } from '@/lib/contexto-empresa-regras'

/**
 * P107-D — contexto da própria empresa.
 * GET ?relevantes=nicho,tipoCliente → atributos atuais (com origem e alertas) e,
 * no máximo, UMA pergunta sugerida entre as chaves relevantes para o momento.
 */
export async function GET(request: NextRequest) {
  try {
    const usuario = await requireUserApi()
    const atributos = await obterContexto(usuario.empresaId)
    const relevantes = (request.nextUrl.searchParams.get('relevantes') ?? '')
      .split(',').map((c) => c.trim()).filter(chaveValida) as ChaveContexto[]
    const porChave = Object.fromEntries(atributos.map((a) => [a.chave, a]))
    return NextResponse.json({ data: { atributos, perguntaSugerida: proximaPergunta(relevantes, porChave, new Date()) } })
  } catch (err) {
    return handleApiError(err)
  }
}

const schema = z.object({
  chave: z.string().refine(chaveValida, 'Chave desconhecida'),
  valor: z.string().trim().max(300).nullable(), // null = "não sei / prefiro não informar"
  confirmar: z.boolean().optional(),
})

/** Declarar, corrigir ou confirmar um atributo (sempre DECLARADO pelo empresário). */
export async function POST(request: NextRequest) {
  try {
    const usuario = await requireUserApi()
    const limite = await checarLimiteMutacao(usuario.id)
    if (limite) return limite
    const parsed = schema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) return NextResponse.json({ error: 'Dados inválidos', detalhes: parsed.error.flatten().fieldErrors }, { status: 422 })
    const { chave, valor, confirmar } = parsed.data
    const resultado = await registrarAtributo(usuario.empresaId, {
      chave: chave as ChaveContexto, valor, origem: 'DECLARADO', fonteTipo: 'tela', registradoPorId: usuario.id, confirmar,
    })
    if (resultado === 'invalido') return NextResponse.json({ error: 'Valor não aceito para este campo.' }, { status: 422 })
    return NextResponse.json({ data: { resultado } })
  } catch (err) {
    return handleApiError(err)
  }
}
