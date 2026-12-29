import type { NextConfig } from 'next'

// P109 — Supabase LOCAL (CLI em 127.0.0.1:54321) precisa constar no connect-src,
// senão o navegador bloqueia o login. Só acrescenta quando o endereço é local:
// em produção (https://*.supabase.co) o cabeçalho fica idêntico.
function supabaseLocal(): string {
  try {
    const u = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')
    if (!['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) return ''
    return ` ${u.origin} ${u.origin.replace(/^http/, 'ws')}`
  } catch {
    return ''
  }
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.supabase.co' },
    ],
  },
  headers: async () => [
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains; preload' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        { key: 'Content-Security-Policy', value: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.anthropic.com${supabaseLocal()}; font-src 'self' data:; frame-ancestors 'none'; form-action 'self';` },
      ],
    },
  ],
}

export default nextConfig
