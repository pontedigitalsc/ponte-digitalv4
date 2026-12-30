import { PonteSymbol } from '@/components/brand/ponte-logo'

// P112 — o painel institucional usa a mesma camada azul-noite da página inicial
// (tokens --l-night-*), em vez do azul de interação (bg-primary). Assim entrar,
// cadastrar e recuperar a senha parecem parte do mesmo produto. Textos preservados.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen grid lg:grid-cols-[5fr_7fr]">
      {/* Left: Brand Panel — a promessa da Ponte, não stats de ERP */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[hsl(var(--l-night-900))] p-10 xl:p-14">
        {/* profundidade discreta, sem gradiente chamativo */}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_0%_0%,hsl(var(--l-night-700)/0.55),transparent_60%)]" />
        <div className="relative flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
            <PonteSymbol variant="micro" surface="mono" className="h-5 w-auto text-[hsl(var(--l-text))]" />
          </div>
          <span className="text-lg font-semibold tracking-tight text-[hsl(var(--l-text))]">Ponte Digital</span>
        </div>
        <div className="relative max-w-md space-y-8">
          <p className="font-editorial text-[28px] leading-snug text-[hsl(var(--l-text))] xl:text-[32px]">
            Você não precisa decidir sozinho. Eu ouço, lembro e acompanho a sua empresa — todos os dias.
          </p>
          <ul className="space-y-5">
            {[
              { titulo: 'Eu ouço', texto: 'Nossa conversa fica comigo — e evolui a cada dia.' },
              { titulo: 'Eu acompanho', texto: 'Olho seu caixa, seus clientes e o que mudou desde ontem.' },
              { titulo: 'Eu aviso', texto: 'Quando algo merece atenção, você fica sabendo na hora.' },
            ].map((item) => (
              <li key={item.titulo} className="flex gap-3.5">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[hsl(var(--l-teal))]" />
                <div>
                  <p className="text-[15px] font-semibold text-[hsl(var(--l-text))]">{item.titulo}</p>
                  <p className="text-[15px] leading-relaxed text-[hsl(var(--l-text-soft))]">{item.texto}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-[hsl(var(--l-text-dim))]">
          Ponte Digital — o parceiro que acompanha o dono da empresa
        </p>
      </div>

      {/* Right: Form */}
      <div className="flex items-center justify-center bg-background px-6 py-10 sm:px-10">
        <div className="w-full max-w-[400px]">
          <div className="mb-10 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[hsl(var(--l-night-900))]">
              <PonteSymbol variant="micro" surface="mono" className="h-5 w-auto text-white" />
            </div>
            <span className="text-lg font-semibold tracking-tight">Ponte Digital</span>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}
