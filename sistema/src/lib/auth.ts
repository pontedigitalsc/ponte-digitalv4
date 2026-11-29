import { createSupabaseServerClient } from '@/lib/supabase'
import { prismaSeguro as prisma } from '@/lib/prisma-tenant-safe'
import { redirect } from 'next/navigation'
import type { Usuario } from '@/types'
import { usuarioPodeAcessar } from '@/lib/identidade-regras'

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
export interface OpcoesIdentidade {
  /**
   * P106 — `true` confirma a sessão no Supabase Auth (`getUser()`, ida ao
   * servidor) em vez de só verificar a assinatura localmente.
   *
   * Quando usar: `getClaims()` com chaves ASSIMÉTRICAS verifica o JWT
   * localmente — rápido, mas um logout feito em outro dispositivo ou um
   * usuário apagado no Auth continuam valendo até o token expirar (1 h por
   * padrão). Para operações de administração da plataforma e mudanças de
   * conta, a confirmação no servidor fecha essa janela. Com chaves
   * simétricas (legadas), `getClaims()` já consulta o servidor.
   */
  confirmarNoServidor?: boolean
}

export async function getVerifiedSupabaseUserId(opcoes: OpcoesIdentidade = {}): Promise<string | null> {
  try {
    const supabase = await createSupabaseServerClient()
    if (opcoes.confirmarNoServidor) {
      const { data, error } = await supabase.auth.getUser()
      if (error || !data?.user?.id) return null
      return data.user.id
    }
    const { data, error } = await supabase.auth.getClaims()
    if (error || !data?.claims?.sub) return null
    return data.claims.sub
  } catch {
    return null
  }
}

export async function getCurrentUser(opcoes: OpcoesIdentidade = {}): Promise<Usuario | null> {
  const supabaseId = await getVerifiedSupabaseUserId(opcoes)
  if (!supabaseId) return null

  const encontrado = await prisma.usuario.findUnique({
    where: { supabaseId },
    include: { empresa: { select: { deletedAt: true } } },
  })

  // P106 — usuário desativado (`ativo = false`), excluído (`deletedAt`) ou de
  // empresa excluída perde o acesso imediatamente, mesmo com token ainda
  // válido. Antes, esses campos existiam no banco mas nenhuma camada os verificava.
  if (!encontrado || !usuarioPodeAcessar(encontrado)) return null

  // devolve o Usuario sem o objeto `empresa` auxiliar (formato de sempre)
  const { empresa: _empresa, ...usuario } = encontrado
  void _empresa
  return usuario as unknown as Usuario
}

export async function requireUser(opcoes: OpcoesIdentidade = {}): Promise<Usuario> {
  const user = await getCurrentUser(opcoes)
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
