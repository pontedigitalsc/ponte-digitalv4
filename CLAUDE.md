@AGENTS.md

## Estado técnico — P106 "Operação Escudo" (atualizado em 29/11/2026)

Leia antes de auditar de novo. Nada abaixo está em produção. Passos da fundadora: `docs/05-OPERATIONS/P106-PASSO-A-PASSO.md`.

**Feito e validado localmente (branch `p106/integracao`; hotfix isolado em `p106/hotfix-autenticacao`):**
- Autenticação: `getClaims()` no servidor; usuário inativo/excluído/empresa excluída barrado (`identidade-regras.ts`);
  painel e admin confirmam no servidor (`requireUser({ confirmarNoServidor: true })`).
  Regressões: `scripts/regressao/auth-todas-as-rotas.test.ts` (151), `isolamento-duas-empresas.test.ts`, `auth-cookie-forjado.test.ts`.
- RLS/Data API: migration 013 revisada + ADR-038 (revisa P94). `scripts/verificar-rls.sql`, `verificar-role-app.mjs`, `verificar-rls-ci.sql`.
- Cadastro com confirmação real de e-mail (`/auth/confirmar`, `/api/auth/reenviar-confirmacao`, `cadastro-regras.ts`).
- Plano: contas novas sempre BASICO; Founder ativado recebe PROFISSIONAL com prazo (`beneficio-founder.ts`, migration 014).
- Limite de requisições em Postgres (`rate_limits`, migration 015); IP via `ip-cliente.ts`.
- Eventos: status real (PROCESSADO/FALHA), `metadata.origem`, falhas de handler vão para `dead_letters`.
- CI: `.github/workflows/ci.yml` (nunca executado ainda — sem GitHub vinculado). Testes: `npm test` (89), `npm run test:integracao`.
- Backup: `docs/05-OPERATIONS/BACKUP-RESTAURACAO.md` (ensaio local ok).

**Aguardando aprovação final da fundadora:** migrations 013/014/015 em produção, deploy, ligar confirmação de e-mail em produção.

**Regras permanentes:**
- Banco novo: procedimento em `sistema/README.md` (a 002 é redundante com a 001; não editar nem apagar).
- Toda tabela nova: `ENABLE ROW LEVEL SECURITY` na própria migration; conferir com `scripts/verificar-rls.sql`.
- Leituras de `Event` sempre com `tenantId` (as funções de leitura de `cognitive-pipeline-store.ts` que filtram só por
  `correlationId` não têm chamador; o guard as barra se forem usadas).

**Pendências abertas:** Gemini real e Supabase real não testados (sem credenciais); eventos `ContextoAtualizado`
publicados a cada leitura e sem chave de idempotência; `version` sempre 1; lint (112 erros antigos); resposta da IA não
persistida e contexto do negócio sem estrutura (propostas no relatório P106, aguardando aprovação); tabelas de decisão
sem uso (`OnboardingDecisao`, `DecisaoSinal`, `CasoReal`).
