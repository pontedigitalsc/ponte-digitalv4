'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { loginSchema } from '@/lib/validations'
import { createSupabaseBrowserClient } from '@/lib/supabase-browser'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/form-elements'
import { ReenviarConfirmacao } from '@/components/auth/reenviar-confirmacao'

// Re-export type from schema
type LoginFormData = { email: string; senha: string }

export default function LoginPage() {
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [serverError, setServerError] = useState('')
  // P106-D — e-mail ainda não confirmado: oferece reenvio do link
  const [emailPendente, setEmailPendente] = useState('')

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get('confirmacao')
    if (c === 'outro-navegador') {
      // P111.1 — não afirmamos "confirmado": sem o verificador do cadastro, isso não é comprovável aqui
      setServerError('Este link foi aberto em um navegador diferente do usado no cadastro, então não conseguimos entrar automaticamente. Se a confirmação deu certo, entre com seu e-mail e senha; se o login disser que o e-mail ainda não foi confirmado, peça um novo link.')
      return
    }
    if (c === 'expirada' || c === 'invalida') {
      setServerError('Este link de confirmação venceu ou já foi usado. Entre com e-mail e senha; se ainda não confirmou, peça um novo link.')
    }
  }, [])

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  })

  const onSubmit = async (data: LoginFormData) => {
    setServerError('')
    setEmailPendente('')
    const supabase = createSupabaseBrowserClient()
    const { error } = await supabase.auth.signInWithPassword({
      email: data.email,
      password: data.senha,
    })
    if (error) {
      if (error.code === 'email_not_confirmed') {
        setServerError('Seu e-mail ainda não foi confirmado. Abra o link que enviamos ou peça outro.')
        setEmailPendente(data.email)
        return
      }
      setServerError('E-mail ou senha inválidos.')
      return
    }

    const res = await fetch('/api/experience/login').catch(() => null)
    const redirect = res?.ok ? (await res.json()).redirect : '/dashboard'
    router.push(redirect)
    router.refresh()
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Entrar</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Acesse sua conta para continuar
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            type="email"
            placeholder="seu@email.com"
            autoComplete="email"
            {...register('email')}
          />
          {errors.email && (
            <p className="text-xs text-destructive">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="senha">Senha</Label>
            <Link href="/reset-password" className="text-xs text-primary hover:underline">
              Esqueci a senha
            </Link>
          </div>
          <div className="relative">
            <Input
              id="senha"
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              autoComplete="current-password"
              className="pr-10"
              {...register('senha')}
            />
            <button
              type="button"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.senha && (
            <p className="text-xs text-destructive">{errors.senha.message}</p>
          )}
        </div>

        {serverError && (
          <div className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {serverError}
          </div>
        )}
        {emailPendente && <ReenviarConfirmacao email={emailPendente} />}

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {isSubmitting ? 'Entrando...' : 'Entrar'}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Ainda não tem conta?{' '}
        <Link href="/criar-conta" className="text-primary hover:underline font-medium">
          Comece pela conversa
        </Link>
      </p>
    </div>
  )
}
