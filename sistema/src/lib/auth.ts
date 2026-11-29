import { createSupabaseServerClient } from '@/lib/supabase'
import { prismaSeguro as prisma } from '@/lib/prisma-tenant-safe'
import { redirect } from 'next/navigation'
import type { Usuario } from '@/types'

/**
 * Identidade verificada no servidor (P105 / C1).
 *
 * NUNCA usar `supabase.auth.getSession()` para decidir quem é o usuário no
 * servidor: ele apenas lê o cookie, sem verificar a assinatura do JWT — um
 * cookie forjado era aceito como sessão válida. `getClaims()` verifica o JWT
 * (localmente com chaves assimétricas, ou consultando o Auth server via
 * `getUser()` com chaves simétricas). Qualquer falha de verificação = sem
 * identidade.
 *
 * Retorna apenas o `sub` (id do usuário no Supabase) já verificado.
 */
export async function getVerifiedSupabaseUserId(): Promise<string | null> {
  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.auth.getClaims()
    if (error || !data?.claims?.sub) return null
    return data.claims.sub
  } catch {
    return null
  }
}

export async function getCurrentUser(): Promise<Usuario | null> {
  const supabaseId = await getVerifiedSupabaseUserId()
  if (!supabaseId) return null

  const usuario = await prisma.usuario.findUnique({
    where: { supabaseId },
  })

  return usuario as Usuario | null
}

export async function requireUser(): Promise<Usuario> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  return user
}

export async function getEmpresaDoUsuario(usuarioId: string) {
  const usuario = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    include: { empresa: true },
  })
  return usuario?.empresa ?? null
}

export function temPermissao(role: string, permissaoMinima: 'MEMBRO' | 'GESTOR' | 'ADMIN'): boolean {
  const hierarquia = { MEMBRO: 0, GESTOR: 1, ADMIN: 2 }
  return hierarquia[role as keyof typeof hierarquia] >= hierarquia[permissaoMinima]
}
