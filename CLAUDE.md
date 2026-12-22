@AGENTS.md

## Estado técnico — P108 (22/12/2026)

Decisões da fundadora: Gemini gratuito durante a validação; Livro de Decisões aprovado (ADR-039, migration 019);
publicação pelo caminho do **hotfix** (sem staging completo); GitHub depois, em branch nova.

- Hotfix `p106/hotfix-autenticacao` (sem migrations/schema/dependências): identidade, rotas públicas do diagnóstico
  (`conversa-regras.ts`, finalização atômica, Founder sem duplicar), guard de eventos da P105, motor por sinais, rota de decisões.
- Release `p106/integracao` = hotfix + migrations 013–019; `p108/release-sobre-hotfix` = mesma árvore, por cima do hotfix.
- Motor: `sinais-diagnostico.ts` (pesos por opção, 7 hipóteses, contradições); avaliação `scripts/avaliacao/cenarios-sinteticos.ts` 11/11.
- Testes: `npm test` (116, via jiti), `npm run test:integracao` (18), regressões em `scripts/regressao/` (5 suítes).

## Estado técnico — P107 "Operação Alicerce" (atualizado em 29/11/2026)

Nada está em produção nem em staging (sem acesso). Branches locais: `p106/integracao` (release) e `p106/hotfix-autenticacao` (hotfix isolado, sem migrations).

**Validado localmente:**
- Segurança: identidade no servidor; conversa vinculada só pela própria empresa (`acesso-conversa.ts`); 4 suítes de regressão (170 casos).
- Limite de requisições: Postgres com falha segura por categoria (`seBancoFalhar` em `rate-limit-config.ts`).
- Eventos: idempotência por chave + índice único (migration 016), categorias, trava `conversas.processadaEm`, handlers registrados em `instrumentation.ts`, `SEM_HANDLER`, dead letters recuperáveis (`npm run dlq`).
- IA: `interacoes_ia` (017) — estado, texto exibido, proveniência, operacaoId; limite diário conta essa tabela.
- Contexto: `contexto_empresa` (018) com origem/histórico/contradição; `GET/POST /api/contexto`.
- Founder: benefício nunca rebaixa plano; revogar/reativar; mensagem de fim.
- CI: `scripts/ci/migrate-deploy.sh` (002 só com evidência) e lint sem erros novos (linha de base 111). CI nunca executou (sem GitHub).
- Testes: `npm test` (110), `npm run test:integracao` (14), avaliação `scripts/avaliacao/cenarios-sinteticos.ts` (2/6).

**Decisões e propostas:** ADR-038 (RLS/Data API), ADR-039 (Livro de Decisões — proposta). Governança: `docs/05-OPERATIONS/GOVERNANCA-DADOS.md`.

**Regras permanentes:**
- Banco novo: procedimento em `sistema/README.md` (a 002 é redundante com a 001; não editar nem apagar).
- Toda tabela nova: `ENABLE ROW LEVEL SECURITY` na própria migration; conferir com `scripts/verificar-rls.sql`.
- Leituras de `Event` sempre com `tenantId` (as funções de leitura de `cognitive-pipeline-store.ts` que filtram só por
  `correlationId` não têm chamador; o guard as barra se forem usadas).

**Pendências abertas:** staging/Supabase/Gemini reais não testados; motor determinístico não discrimina margem, operação e equipe nem sinaliza contradições; retenção de eventos e dead letters; exportação de dados por empresa; eventos de rotina com tenantId 'sistema' falham na FK (não persistem); lint (111 antigos).
