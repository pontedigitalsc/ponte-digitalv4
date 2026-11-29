'use client'

import { useState } from 'react'

/** P106-D — botão "reenviar link de confirmação" (resposta sempre genérica). */
export function ReenviarConfirmacao({ email }: { email: string }) {
  const [estado, setEstado] = useState<'pronto' | 'enviando' | 'enviado' | 'erro'>('pronto')
  const [mensagem, setMensagem] = useState('')

  const reenviar = async () => {
    if (!email || estado === 'enviando') return
    setEstado('enviando')
    try {
      const res = await fetch('/api/auth/reenviar-confirmacao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.status === 429) {
        setEstado('erro')
        setMensagem('Muitos pedidos seguidos. Aguarde alguns minutos e tente de novo.')
        return
      }
      setEstado(res.ok ? 'enviado' : 'erro')
      setMensagem(res.ok ? json.data?.mensagem ?? 'Pedido registrado.' : json.error ?? 'Não consegui reenviar agora.')
    } catch {
      setEstado('erro')
      setMensagem('Não consegui reenviar agora.')
    }
  }

  return (
    <div className="space-y-2 text-sm">
      <button
        type="button"
        onClick={reenviar}
        disabled={!email || estado === 'enviando'}
        className="font-medium text-primary underline-offset-4 hover:underline disabled:opacity-50"
      >
        {estado === 'enviando' ? 'Reenviando…' : 'Reenviar link de confirmação'}
      </button>
      {mensagem && <p className="text-muted-foreground">{mensagem}</p>}
    </div>
  )
}
