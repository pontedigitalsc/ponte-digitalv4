/**
 * P106 — regras puras de acesso de um usuário já identificado (sem I/O).
 * Usado por `auth.ts`; testável com node --test.
 */
export interface UsuarioParaAcesso {
  ativo?: boolean | null
  deletedAt?: Date | string | null
  empresa?: { deletedAt?: Date | string | null } | null
}

/** Usuário inexistente, desativado, excluído ou de empresa excluída → sem acesso. */
export function usuarioPodeAcessar(usuario: UsuarioParaAcesso | null | undefined): boolean {
  if (!usuario) return false
  if (usuario.ativo === false) return false
  if (usuario.deletedAt) return false
  if (usuario.empresa?.deletedAt) return false
  return true
}
