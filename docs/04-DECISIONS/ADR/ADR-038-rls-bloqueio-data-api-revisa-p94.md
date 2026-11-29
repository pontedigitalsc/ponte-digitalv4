# ADR-038: Bloqueio da Data API do Supabase com RLS sem políticas (revisa a decisão P94)

**Data:** 2026-11-29
**Status:** Aceita para validação em staging — aplicação em produção depende de aprovação da fundadora (P106 §2, decisão 2)
**Substitui:** a decisão de escopo "P94 — RLS: NÃO conectar nesta fase" (`docs/05-OPERATIONS/KNOWN_ISSUES.md`)

## Contexto

Na P94 decidiu-se não corrigir o RLS, tratando-o como "defesa em profundidade latente": a barreira real de isolamento seria a disciplina de `empresaId` nas queries do Prisma.

A auditoria P105/P106 encontrou fatos que invalidam a premissa:

1. `prisma/rls-policies.sql` **nunca pôde ser executado**: referencia `empresa_id` e `supabase_id`, mas as colunas reais são `"empresaId"` e `"supabaseId"`; falha já na função `get_empresa_id()`. Cobria 31 das 62 tabelas.
2. O Supabase expõe o schema `public` pela **Data API** usando a chave anônima, que é pública (vai no navegador). Sem RLS, a Data API não passa pelo Prisma nem pela disciplina de `empresaId`: o isolamento do código não protege esse caminho.
3. A Ponte **não usa** a Data API: no navegador, só `supabase.auth.*` (login, logout, senha); no servidor, só Prisma e `auth.admin`. Não há `.from()`, `.rpc()`, storage nem realtime (verificado no código em 29/11/2026).
4. Por padrão, o Supabase concede privilégios a `anon`/`authenticated` em toda tabela nova do `public`.

## Decisão

Fechar a Data API para as roles `anon` e `authenticated` em três camadas, sem criar políticas (migration `013_p105_rls_bloqueio_api_publica`):

1. **RLS habilitado em todas as tabelas** do `public` (sem políticas = nenhuma linha para quem não é dono).
2. **Privilégios revogados** de `anon`/`authenticated` em tabelas, sequências e funções; `EXECUTE` de funções revogado de `PUBLIC`.
3. **Privilégios padrão removidos** para objetos futuros criados pela role da migration (tabelas, sequências, funções).

A migration aborta antes de alterar algo se a role executora não for dona das tabelas nem tiver `BYPASSRLS`. Como camada adicional, recomenda-se **desligar a Data API** nas configurações do projeto Supabase (reversível, sem código).

Toda migration futura que criar tabela deve incluir `ENABLE ROW LEVEL SECURITY`; o CI roda `scripts/verificar-rls-ci.sql` e falha caso contrário.

## Alternativas consideradas

- **Manter P94 (não fazer nada):** rejeitada. Deixa o banco acessível pela chave pública se o RLS estiver desligado no projeto.
- **Corrigir as políticas por empresa do `rls-policies.sql`:** rejeitada nesta fase. Exige mapear `auth.uid()` → `empresaId` em 62 tabelas e manter políticas para uma API que a Ponte não usa. Mais superfície, nenhum benefício.
- **Só desligar a Data API, sem migration:** insuficiente sozinha. É configuração de painel (pode ser religada), não fica versionada, e não protege um ambiente novo criado a partir das migrations.
- **`FORCE ROW LEVEL SECURITY`:** rejeitada. Aplicaria o RLS também ao dono, bloqueando o Prisma.

## Consequências

- Positivas: a chave anônima não lê nem escreve nenhuma tabela, view, sequência ou função do `public`, inclusive em objetos criados depois; o Prisma (dono) continua operando sem mudança (validado em banco descartável simulando os padrões do Supabase).
- Negativas: se um dia a Ponte quiser usar a Data API, será preciso criar políticas explícitas por tabela — decisão a ser registrada em novo ADR.
- Risco operacional: se a role da aplicação (`DATABASE_URL`) não for dona das tabelas, o app perderia acesso. Mitigação: rodar `node scripts/verificar-role-app.mjs` antes; a trava da migration cobre a role de `DIRECT_URL`.

## Recuperação (sem desligar o RLS)

Se, após a 013, o app falhar com `permission denied` ou consultas vazias:

1. Não desabilitar o RLS nem reconceder privilégios a `anon`/`authenticated`.
2. Rodar `node scripts/verificar-role-app.mjs` para identificar a role do app.
3. Corrigir só para a role do app, por uma destas vias: apontar `DATABASE_URL` para a role dona das tabelas; ou transferir a propriedade das tabelas para a role do app; ou criar política específica para ela (`CREATE POLICY app_acesso ON <tabela> TO <role_do_app> USING (true) WITH CHECK (true)`).
4. A Data API continua fechada em todos os casos.
