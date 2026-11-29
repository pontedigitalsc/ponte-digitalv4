// P106-D — regras puras do cadastro com confirmação de e-mail (sem I/O, testáveis).

/** Resposta mínima do supabase.auth.signUp que importa para a decisão. */
export interface ResultadoSignUp {
  user: { id: string; identities?: unknown[] | null; email_confirmed_at?: string | null } | null
}

export type SituacaoCadastro =
  | 'novo_ou_pendente' // conta nova, ou existente ainda não confirmada (o Supabase reenvia o e-mail)
  | 'email_ja_confirmado' // e-mail já tem conta confirmada: nada é criado
  | 'falha'

/**
 * Com a confirmação de e-mail ligada, o Supabase NÃO devolve erro para e-mail já
 * cadastrado (proteção contra enumeração): devolve um usuário "ofuscado" com
 * `identities` vazio. Tratamos os dois casos com a MESMA resposta ao visitante.
 */
export function classificarSignUp(r: ResultadoSignUp): SituacaoCadastro {
  if (!r.user?.id) return 'falha'
  if (Array.isArray(r.user.identities) && r.user.identities.length === 0) return 'email_ja_confirmado'
  return 'novo_ou_pendente'
}

export const TIPOS_CONFIRMACAO = ['signup', 'email', 'recovery', 'email_change', 'invite'] as const
export type TipoConfirmacao = (typeof TIPOS_CONFIRMACAO)[number]

export function tipoConfirmacaoValido(tipo: string | null): tipo is TipoConfirmacao {
  return !!tipo && (TIPOS_CONFIRMACAO as readonly string[]).includes(tipo)
}

/** Para onde levar a pessoa depois do link. Só caminhos internos (evita open redirect). */
export function destinoAposConfirmacao(tipo: TipoConfirmacao, next: string | null): string {
  if (tipo === 'recovery') return '/reset-password/confirmar'
  if (next && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\')) return next
  return '/minha-empresa-hoje'
}

/** Mensagem única, para conta nova, pendente ou já existente (não revela qual). */
export const MENSAGEM_CONFIRMACAO_GENERICA =
  'Se este e-mail puder ser usado, enviamos um link de confirmação. Abra o link para entrar. ' +
  'Se você já tem conta, entre pelo login ou recupere a senha.'
