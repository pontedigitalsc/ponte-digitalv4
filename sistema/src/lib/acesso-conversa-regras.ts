// P107-A — quem pode usar uma conversa (diagnóstico) identificada pelo cookie conv_token.
// Rota pública não é rota sem dono: conversa já vinculada a uma empresa só é
// acessível pela própria empresa, logada. Conversa anônima segue anônima.
export type DecisaoAcessoConversa = 'permitido' | 'exige_login' | 'proibido'

export function decidirAcessoConversa(
  empresaDaConversa: string | null | undefined,
  usuario: { empresaId: string } | null | undefined
): DecisaoAcessoConversa {
  if (!empresaDaConversa) return 'permitido'
  if (!usuario) return 'exige_login'
  return usuario.empresaId === empresaDaConversa ? 'permitido' : 'proibido'
}
