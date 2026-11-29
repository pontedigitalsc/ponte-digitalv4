/**
 * P106-D — IP do visitante para limites de requisição.
 * Na Vercel, `x-forwarded-for` é SOBRESCRITO pela plataforma (o visitante não
 * consegue forjar) e `x-vercel-forwarded-for` traz o mesmo valor mesmo atrás de
 * outro proxy. Fora da Vercel esses cabeçalhos vêm do cliente — por isso o IP
 * nunca é a única chave nos fluxos sensíveis (soma-se e-mail ou usuário).
 */
export function ipDoCliente(headers: Headers): string {
  const primeiro = (v: string | null) => v?.split(',')[0]?.trim() || null
  return (
    primeiro(headers.get('x-vercel-forwarded-for')) ??
    primeiro(headers.get('x-real-ip')) ??
    primeiro(headers.get('x-forwarded-for')) ??
    'desconhecido'
  )
}
