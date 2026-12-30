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

/**
 * P111 — o que fazer com o retorno de um link de e-mail do Supabase.
 * Dois formatos chegam a /auth/confirmar:
 *  - token_hash + type: modelo de e-mail personalizado (P106), verificado aqui;
 *  - code: modelo PADRÃO da Supabase (fluxo PKCE). A Supabase já confirmou o
 *    e-mail ANTES de redirecionar; a troca do code por sessão só funciona no
 *    mesmo navegador do cadastro. Em outro aparelho, o e-mail está confirmado
 *    e a pessoa só precisa entrar.
 * No plano gratuito sem SMTP próprio, o modelo padrão não pode ser editado,
 * por isso os dois formatos são aceitos.
 */
export type RetornoConfirmacao =
  | { acao: 'verificar_token'; tokenHash: string; tipo: TipoConfirmacao }
  | { acao: 'trocar_code'; code: string; tipo: TipoConfirmacao }
  | { acao: 'erro'; motivo: 'expirada' | 'invalida' }

export function classificarRetornoConfirmacao(params: URLSearchParams): RetornoConfirmacao {
  if (params.get('error') || params.get('error_code')) return { acao: 'erro', motivo: 'expirada' }
  const tipoBruto = params.get('type')
  const tokenHash = params.get('token_hash')
  if (tokenHash) {
    return tipoConfirmacaoValido(tipoBruto) ? { acao: 'verificar_token', tokenHash, tipo: tipoBruto } : { acao: 'erro', motivo: 'invalida' }
  }
  const code = params.get('code')
  if (code) {
    if (tipoBruto && !tipoConfirmacaoValido(tipoBruto)) return { acao: 'erro', motivo: 'invalida' }
    return { acao: 'trocar_code', code, tipo: (tipoBruto as TipoConfirmacao | null) ?? 'signup' }
  }
  return { acao: 'erro', motivo: 'invalida' }
}

/**
 * P111.1 — marca de recuperação de senha. Só /auth/confirmar a cria, e só depois
 * de validar um link de RECUPERAÇÃO no servidor. A tela de nova senha só abre o
 * formulário com essa marca (ou com o evento PASSWORD_RECOVERY): uma sessão comum,
 * de quem encontrou um computador logado, não basta. Não é a barreira final: a
 * API da Supabase aceita troca de senha de qualquer sessão; a proteção definitiva
 * é ligar "Secure password change" no painel (exige nova autenticação > 24h).
 */
export const COOKIE_RECUPERACAO = 'ponte_recuperacao'
export const DURACAO_RECUPERACAO_S = 15 * 60

/** Só no navegador: a marca é de uso único e sai assim que a senha é trocada. */
export function apagarMarcaRecuperacao(): void {
  document.cookie = `${COOKIE_RECUPERACAO}=; Max-Age=0; Path=/reset-password`
}

export function temMarcaRecuperacao(cookieHeader: string): boolean {
  return cookieHeader.split(';').some((c) => c.trim() === `${COOKIE_RECUPERACAO}=1`)
}

/**
 * P111.1 — para onde vai quem chega com ?code= e a troca falha. A mensagem
 * precisa ser verdadeira em qualquer caso: sem o verificador (outro navegador)
 * não dá para provar que o link era legítimo, então não afirmamos "confirmado".
 */
export function destinoFalhaCode(erro: { name?: string; code?: string } | null, tipo: TipoConfirmacao = 'signup'): string {
  const outroNavegador = erro?.name === 'AuthPKCECodeVerifierMissingError' || erro?.code === 'pkce_code_verifier_not_found'
  if (tipo === 'recovery') return `/reset-password?link=${outroNavegador ? 'outro-navegador' : 'invalido'}`
  return outroNavegador ? '/login?confirmacao=outro-navegador' : '/login?confirmacao=invalida'
}

/** Mensagem única, para conta nova, pendente ou já existente (não revela qual). */
export const MENSAGEM_CONFIRMACAO_GENERICA =
  'Se este e-mail puder ser usado, enviamos um link de confirmação. Abra o link para entrar. ' +
  'Se você já tem conta, entre pelo login ou recupere a senha.'
