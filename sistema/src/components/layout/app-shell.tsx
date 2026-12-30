'use client'

import { useState } from 'react'
import { Sidebar } from './sidebar'
import { Header } from './header'
import type { Usuario } from '@/types'
import type { ModulosLiberados } from '@/engine'

interface AppShellProps {
  children: React.ReactNode
  usuario?: Pick<Usuario, 'nome' | 'email' | 'avatar' | 'cargo'> | null
  nomeEmpresa?: string
  titulo?: string
  modulosLiberados?: ModulosLiberados | null
  plataforma?: boolean
}

export function AppShell({ children, usuario, nomeEmpresa, titulo, modulosLiberados, plataforma }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [menuMobileAberto, setMenuMobileAberto] = useState(false)

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      {/* Overlay do menu mobile */}
      {menuMobileAberto && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
          onClick={() => setMenuMobileAberto(false)}
          aria-hidden="true"
        />
      )}

      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        mobileAberto={menuMobileAberto}
        onCloseMobile={() => setMenuMobileAberto(false)}
        nomeEmpresa={nomeEmpresa}
        modulosLiberados={modulosLiberados?.todosLiberados ? null : (modulosLiberados?.modulos ?? null)} // P110 — "todos liberados" passa a valer no menu
        plataforma={plataforma}
      />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">{/* P110 — min-w-0: o conteúdo não empurra o cabeçalho para fora da tela */}
        <Header
          usuario={usuario}
          titulo={titulo}
          onAbrirMenu={() => setMenuMobileAberto(true)}
        />
        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  )
}
