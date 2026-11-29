'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ReenviarConfirmacao } from '@/components/auth/reenviar-confirmacao'

export default function CriarContaPage() {
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')
  const [nomeEmpresa, setNomeEmpresa] = useState('')
  const [verificando, setVerificando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [confirmacaoEnviada, setConfirmacaoEnviada] = useState(false)
  const router = useRouter()

  useEffect(() => {
    fetch('/api/conversa').then((res) => {
      if (!res.ok) router.push('/conversa')
      else setVerificando(false)
    }).catch(() => {
      router.push('/conversa')
    })
  }, [router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (enviando) return

    if (senha !== confirmarSenha) {
      setErro('As senhas não conferem')
      return
    }

    setEnviando(true)
    setErro(null)

    try {
      const res = await fetch('/api/auth/criar-conta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome, email, senha, nomeEmpresa }),
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error ?? 'Não consegui guardar isso agora')
      }

      // P106-D — sem auto-login: a conta só entra depois de confirmar o e-mail.
      // A conversa já ficou vinculada à empresa no servidor.
      setConfirmacaoEnviada(true)
      setEnviando(false)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não consegui guardar isso agora')
      setEnviando(false)
    }
  }

  if (confirmacaoEnviada) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Confirme seu e-mail</h1>
        <p className="text-sm text-muted-foreground">
          Enviamos um link para <strong>{email}</strong>. Abra o link para entrar — tudo o que conversamos já está guardado.
          Se não chegar em alguns minutos, olhe o spam ou peça outro link.
        </p>
        <ReenviarConfirmacao email={email} />
      </div>
    )
  }

  if (verificando) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center space-y-3">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Verificando sua conversa...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-xl font-semibold">Guardar esta caminhada</h1>
        <p className="text-sm text-muted-foreground">
          Crie sua conta para preservar tudo que conversamos. Tudo ficará guardado e vai evoluir com você.
        </p>
      </div>

      {erro && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2 text-sm text-destructive">
          {erro}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label className="text-sm font-medium">Seu nome</label>
          <input
            type="text"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            required
            placeholder="Como prefere ser chamado?"
            className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Nome da empresa</label>
          <input
            type="text"
            value={nomeEmpresa}
            onChange={(e) => setNomeEmpresa(e.target.value)}
            required
            placeholder="Sua empresa"
            className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">E-mail</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="seu@email.com"
            className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Senha</label>
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            required
            minLength={6}
            placeholder="Mínimo 6 caracteres"
            className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Confirmar senha</label>
          <input
            type="password"
            value={confirmarSenha}
            onChange={(e) => setConfirmarSenha(e.target.value)}
            required
            minLength={6}
            placeholder="Digite a senha novamente"
            className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>

        <button
          type="submit"
          disabled={enviando}
          className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-40"
        >
          {enviando ? 'Guardando...' : 'Guardar e acessar'}
        </button>
      </form>
    </div>
  )
}
