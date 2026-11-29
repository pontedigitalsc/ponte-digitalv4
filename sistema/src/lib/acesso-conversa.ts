import { prisma } from '@/lib/prisma'
import { AuthenticationError, AuthorizationError } from '@/lib/app-errors'
import { decidirAcessoConversa } from '@/lib/acesso-conversa-regras'

/** P107-A — aplica a regra a TODAS as conversas do token (não só à mais recente). */
export async function validarAcessoConversa(token: string, usuario: { empresaId: string } | null): Promise<void> {
  // prisma base: a busca é por token (segredo do visitante), antes de existir empresa
  const conversas = await prisma.conversa.findMany({
    where: { token, deletedAt: null },
    select: { empresaId: true },
  })
  for (const c of conversas) {
    const decisao = decidirAcessoConversa(c.empresaId, usuario)
    if (decisao === 'exige_login') throw new AuthenticationError('Entre na sua conta para continuar esta conversa.')
    if (decisao === 'proibido') throw new AuthorizationError('Esta conversa pertence a outra empresa.')
  }
}
