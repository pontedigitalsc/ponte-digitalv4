// P112 — nunca exibir um nome genérico ou vazio. Sem nome real cadastrado,
// a frase é montada de forma neutra (sem vocativo).
export function primeiroNome(nome: string | null | undefined): string {
  return (nome ?? '').trim().split(/\s+/)[0] ?? ''
}

/** "Ana, sua empresa hoje" — ou "Sua empresa hoje" quando não há nome. */
export function comVocativo(nome: string, resto: string): string {
  const r = resto.trim()
  if (!nome) return r.charAt(0).toUpperCase() + r.slice(1)
  return `${nome}, ${r}`
}
