@AGENTS.md

## Estado técnico — P105 (atualizado em 29/11/2026)

Leia antes de auditar de novo. Evidências completas no relatório P105 entregue ao fundador.

**Corrigido e validado (código local, ainda NÃO em produção):**
- C1 autenticação: `src/lib/auth.ts` e `src/proxy.ts` usam `getClaims()`; nunca `getSession()` no servidor.
  Regressão: `scripts/regressao/auth-cookie-forjado.test.ts` (integração).
- C2 eventos: guard multiempresa usa `tenantId` em `Event`/`DeadLetter` (`src/lib/tenant-guard-regras.ts`).
- C3 Gemini: chunks são incrementais; `GeminiStream` repassa cada um inteiro.
- UX1: devolutivas usam rótulos das opções (`src/engine/rotulos-respostas.ts`).
- UX2 (revisado na P106): contas novas sempre BASICO; Founder ativado recebe PROFISSIONAL por `FOUNDER_VALIDACAO_DIAS` (beneficio-founder.ts). Cadastro atômico com compensação no Auth.
- `npm test` roda todos os testes; `npm run lint` voltou a rodar de verdade (112 erros pré-existentes, 90 são `any`).

**Aguardando autorização do fundador:**
- Migration `013_p105_rls_bloqueio_api_publica` (RLS + bloqueio das roles da Data API). Conflita com a decisão
  P94 de não mexer em RLS: o achado novo é que o `rls-policies.sql` nunca funcionou.
- Deploy em produção de tudo acima.

**Regras permanentes:**
- Banco novo: procedimento em `sistema/README.md` (a 002 é redundante com a 001; não editar nem apagar).
- Toda tabela nova: `ENABLE ROW LEVEL SECURITY` na própria migration; conferir com `scripts/verificar-rls.sql`.
- Leituras de `Event` sempre com `tenantId` (as funções de leitura de `cognitive-pipeline-store.ts` que filtram só por
  `correlationId` não têm chamador; o guard as barra se forem usadas).

**Pendências abertas (prioridade P105):** rate limit em memória (P1), lint (P2), eventos emitidos a cada
visualização de página (P2), resposta da IA não persistida (P1 para o Livro de Decisões), empresa sem
nicho/porte/região estruturados (P1 para o repertório dos Founders), tabelas de decisão sem uso
(`OnboardingDecisao`, `DecisaoSinal`, `CasoReal`).
