# Known Issues

## P100C — Governança e Consolidação (16/08/2026): resumo dos achados registrados

**Status:** Registro de auditoria — nenhuma decisão unilateral tomada além da remoção do resíduo de identidade (ver abaixo). Fundamento: documentação de fontes da verdade agora em `docs/05-OPERATIONS/PONTE-SOURCE-OF-TRUTH.md`, `GOVERNANCA-DE-DESENVOLVIMENTO.md` e `REPORTS/P100C-STATUS-DA-PONTE.md`.

1. **Favicon `app/favicon.ico` removido (resíduo pré-P96 corrigido).** O arquivo físico `sistema/src/app/favicon.ico` (pré-P96, preto/branco, quadrado com losango) era lido pela file convention do Next (gera `<link rel="icon" href="/favicon.ico">`) e **sobrescrevia** o canônico `app/icon.svg` P100B. O comentário em `layout.tsx` dizia que era "placeholder padrão não removível" — incorreto (toolchain lê o arquivo se ele existir). Removido na P100C; `app/icon.svg` + `public/favicon.svg` são os canônicos. `SMOKE_TEST.md` atualizado para `/icon.svg`. **Observação:** o comportamento de /favicon.ico em produção após a remoção foi validado no deploy P100C (ver relatório P100C).
2. **Conflito documental `/api/patrimonio` × `/api/cognitive-heritage` (duplicação).** `RFC-002` recomenda manter `/api/patrimonio`; `SPRINTS/C1-C3-impact-reports.md` recomenda manter `/api/cognitive-heritage`. Sem consumidor nenhum no frontend. **Decisão pendente do Fundador.**
3. **Notas desatualizadas do KNOWN_ISSUES:** (a) soft delete — lista antiga dizia "7 models sem deletedAt"; verificação do schema atual mostra 58/62 com `deletedAt` (só 4 logs de plataforma sem, por design); (b) RLS — nota antiga diz 11 tabelas/8 policies; arquivo atual cobre 31/31 (mas ~50% do schema, tabelas novas das migrations 008–012 fora); (c) `prismaSeguro` — nota P94 dizia "majoria usa cliente direto"; hoje 9/10 services usam o wrapper (`atendimento.service` é a exceção).
4. **`/register` residual no proxy:** `sistema/src/proxy.ts` lista `/register` como rota pública, mas a rota foi eliminada no P41 — resíduo documental/código (rota não existe).
5. **Sitemap incompleto:** `/explorar` ativo/linkado mas ausente do `sitemap.ts` (P0-6).
6. **APIs órfãs/legadas catalogadas (ver P100C-STATUS):** `sessao/iniciar`, `relacao` e `relacao/perguntas/[id]/responder`, `cognitive/panel`, `cognitive/decisoes` — sem consumidor; nenhuma removida nesta rodada (governar ≠ apagar).
7. **Rate limit in-memory** sem cobertura nas rotas de plataforma e leituras cognitivas — registrar para rodada de segurança.
8. **Migrations 001/002 duplicam tabelas** (`respostas_conversa`, `momento_wow`, `fricoes`, `sinais_valor`, `auditoria_recomendacoes`, `plataforma_snapshots`, etc.) — possível débito a conferir com histórico aplicado real.
9. **Cópias de ambiente:** `evolucao-os` tem `.git` próprio ligado ao MESMO remote (HEAD antigo P70) — proibido desenvolver lá. Ver `PONTE-SOURCE-OF-TRUTH.md` §3.

## P94 — tenant wrapper (`prismaSeguro`) e RLS: decisão de NÃO conectar nesta fase (documentado apenas)

> **Revisado na P106 (29/11/2026) — ver `docs/04-DECISIONS/ADR/ADR-038-rls-bloqueio-data-api-revisa-p94.md`.** A parte de RLS desta decisão foi substituída: o `rls-policies.sql` nunca pôde ser executado (colunas com nomes errados) e a Data API do Supabase não passa pelo Prisma. O `prismaSeguro` também passou a ser corrigido (P105/C2). O texto abaixo é mantido como histórico.

**Status:** Aceito (decisão de escopo registrada pelo usuário — não é bug)
**Prioridade:** Alta (conhecida; mitigada por decisão de fase)
**Descrição:** a rodada P94 auditou a coluna "segurança/isolamento entre empresas" e confirmou o estado já conhecido: (a) `sistema/src/lib/prisma-tenant-safe.ts` define o wrapper `prismaSeguro` (detecta queries sem `empresaId` no `where`), mas nem todos os services o importam — a maioria usa o cliente direto (`@/lib/prisma`); (b) `sistema/prisma/rls-policies.sql` habilita RLS em 11 tabelas mas só cria policy em 8 (`empresas`, `contatos` e `etapas_implantacao` sem policy), e a role de conexão do Prisma (Supabase `service_role`) ignora RLS por padrão — ou seja, o RLS hoje é defesa em profundidade latente, não a barreira real. **Decisão do usuário na P94: NÃO conectar o wrapper nem corrigir as policies agora** — apenas registrar. Motivo: nesta fase, a barreira real de isolamento é a disciplina de query com `empresaId` no `where` (aplicada em TODAS as rotas auditadas), e conectar o wrapper/RLS seria mudança transversal com risco sem valor imediato ao empresário.
**Ação:** manter a disciplina de `empresaId` no código novo como hoje. Quando houver evidência de risco real (multi-usuário ativo, feature multiempresa, agente externo) ou quando a arquitetura evoluir, conectar `prismaSeguro` por service e completar as policies do RLS. Detalhe no `AUDITORIA_INTEGRAL_PONTE.md` (seção Segurança/Isolamento).

## P94 — barrel de tipos do `lucide-react` truncado silenciosamente pelo tsc (bug de tooling com workaround)

**Status:** Aceito (workaround aplicado — não é bug do produto)
**Prioridade:** Baixa (afeta só desenvolvimento/tooling)
**Descrição:** durante a P94 (P0-1) descobriu-se que `node_modules/lucide-react/dist/lucide-react.d.ts` é uma **linha única gigante** (linha 26255, ~155KB) no barrel export; o TypeScript **trunca silenciosamente** essa linha, então vários ícones não existem para o tsc (TS2305/TS2724) mesmo existindo no runtime. Funcionam: `Moon`, `User`, `LogOut`, `ChevronRight`, `LayoutDashboard`, `BookOpen`, `MessageCircle`, `Sparkles`, `Compass`, `Clock`, `Inbox`, `RefreshCw`, `Building2`, `Eye`, `ListOrdered`, `HelpCircle`, `LucideIcon`. Falham: `Menu`, `PanelLeft`, `AlignJustify`, `SquareMenu`, `LayoutList`, `List`, `Square`, `LibraryBig`, `ListStart`, `PanelLeftClose`, `Rows3`, `SlidersHorizontal`, `TextAlignJustify`, `createLucideIcon`, `icons`, `LucideProps`. Confirmado que não é posicional nem cache (`tsbuildinfo` removido, `--skipLibCheck false`, `traceResolution` OK); `lucide-react@1.31.0` mantém o mesmo formato. **Workaround:** o ícone de hamburger `Menu` foi substituído por SVG inline (`MenuIcon`) no header — zero dependência nova, zero impacto em runtime.
**Ação:** ao precisar de ícones do lucide, testar contra o tsc antes e preferir os que já funcionam (liste acima) ou usar SVG inline quando o ícone falhar. Opção futura: fixar versão/formatar a `.d.ts`, ou trocar de biblioteca de ícones — não vale a pena agora.

## P85 — Identidade definitiva (Bloco A): deploy das migrations 008+009 + plantação da fundação pendentes

**Status:** Pendente (requer autorização do usuário)
**Prioridade:** Alta
**Descrição:** o Bloco A do P85 (identidade Founder: enum `PlatformRole` com `FOUNDER`/`APOIADOR`, tabela `EmpresaUsuario`/`empresa_usuarios`, `scripts/plantar-fundacao.ts`) está implementado com `tsc`, `test:plataforma` (5/5) e `npm run build` limpos. **Ainda não aplicado ao banco de produção.** Sequência de deploy obrigatória: (1) aplicar as migrations `008_founder_access` **e** `009_ponte_usa_a_ponte` (`npx prisma migrate deploy` — sem a `008`, a `009` altera um tipo que ainda não existe no banco); (2) rodar `npm run founder:plantar-fundacao` com `FOUNDER_BOOTSTRAP_SUPABASE_ID`/`FOUNDER_BOOTSTRAP_EMAIL` (one-shot, remover as vars depois).
**Legado documentado (decisão — não é bug):** existem **três empresas "Ponte Digital"** em produção — `ponte-digital-mrph3h2o` (17/07, conta `pontedigitalsc`), `ponte-digital` (26/07, empresa do seed) e `ponte-digital-msb3q4ww` (02/08). **Apenas a canônica (`slug: ponte-digital`, do seed) é renumerada** (Apoiador nº2 / Fundador nº2) pelo script; as outras duas **não são apagadas nem renumeradas** (histórico jamais é apagado). É esperado que o domínio público e relatórios tratem a canônica como "a Ponte Digital".
**Ação:** autorização do usuário → commit/push → aplicar migrations em produção → rodar `founder:plantar-fundacao` → validar `empresas` (Imperador nº1 e Ponte canônica nº2) e a membership do Founder → atualizar `P85_PONTE_USA_A_PONTE.md`. **O Bloco B (Conversa de Configuração Cognitiva, P86) já está implementado** (`P86_CONFIGURACAO_COGNITIVA.md`) — a validação ao vivo depende deste deploy do Bloco A.

## P84 — Founder Access: código pronto; deploy da migration + bootstrap em produção pendentes

**Status:** Pendente (requer autorização do usuário)
**Prioridade:** Alta
**Descrição:** a camada de plataforma (identidade `platformRole`, matriz de 5 permissões, `auditorias_plataforma`, `requirePlataforma`, `/api/health/plataforma`, re-gate das áreas internas) está implementada com testes e typecheck verdes (`npm run test:plataforma`, `tsc --noEmit`). **Ainda não aplicada ao banco de produção**: migration `008_founder_access` + `npm run founder:provision` (com `FOUNDER_BOOTSTRAP_SUPABASE_ID`/`FOUNDER_BOOTSTRAP_EMAIL`, depois remover as vars — bootstrap é one-shot).
**Impacto conhecido:** após o deploy, usuários `ADMIN` de empresas clientes **perdem** acesso a `/painel-do-fundador` e `/admin/*` — comportamento novo a comunicar no changelog de produto.
**Ação:** autorização do usuário → commit/push do P84, aplicar a migration em produção (fluxo padrão: `npx prisma migrate deploy`), rodar o `provision`, validar `/api/health` e rotas de plataforma ao vivo, atualizar `P84_FOUNDER_ACCESS.md`.

## Copiloto Operacional — arquitetura desenhada, motor puro entregue; gate de campo mantido

**Status:** Aceito (decisão registrada — não é bug)
**Prioridade:** Média
**Descrição:** a rodada "Copiloto Operacional" (evolução da P92) entregou **arquitetura conceitual** (`docs/03-ENGINEERING/OPERACIONAL/ARQUITETURA_DO_COPILOTO_OPERACIONAL.md`), **kit de reunião** (`docs/05-OPERATIONS/P79/KIT_REUNIAO_SOUZA_MESTRINHO.md`) e **motor puro** `sistema/src/engine/copiloto-operacional.ts` (14 testes) que classifica Nv de intervenção 0–4 e monta a "Visão do gerente" **apenas a partir do registrado no caderno P92**. **Nada de P80/P81/P82 foi liberado**: o gate de campo real continua (OBSERVADO = ∅), então eventos operacionais, OS/Workflow e regras da Souza Mestrinho ficam para depois da reunião com a empresa.
**Ação:** após a reunião com a Souza Mestrinho (usar o kit), preencher `REGISTRO_CAMPO_SOUZA_MESTRINHO_<data>.md`, alimentar o caderno P92 e só então revisar com o dono o nível de intervenção/contexto gerados pelo motor; reavaliar a abertura do P80/P81.

## Nomenclatura da empresa-piloto — "Mestre Metais" × "Souza Mestrinho Metais"

**Status:** Resolvida (decisão do fundador — canônico é **Souza Mestrinho Metais**)
**Prioridade:** Baixa
**Descrição:** o briefing da rodada "Copiloto Operacional" citou o laboratório como "Mestre Metais"; todos os artefatos do repositório (P79, P92, docs de campo, código `TEMPLATE_SERRALHERIA`, relatórios) usam **Souza Mestrinho Metais** (serralheria/metais, Palhoça). Decidido com o usuário manter **Souza Mestrinho Metais** como nome canônico e considerar "Mestre Metais" uma variação informal da mesma empresa — sem corrigir docs existentes.
**Ação:** manter Souza Mestrinho Metais em novos artefatos; registrar a variação quando aparecer.

## P80 + P81 + P82 — Motor Operacional bloqueado: ausência de evidência de campo (Souza Mestrinho)

**Status:** Bloqueado (decisão de fase registrada — não é bug)
**Prioridade:** Alta (é o gate de todo o motor operacional)
**Descrição:** o P80 (Motor de Workflow) e o P81 (Aprendizado Operacional) estão em documentação conceitual, **sem código**. O **P82 (O Campo Real, 8/8/2026)** executou o programa de campo e **reiterou o bloqueio**: nenhum registro real de campo da Souza Mestrinho existe no repositório (OBSERVADO = ∅; só os documentos do plano P79 e o template). Pela regra absoluta do programa, o workflow não pode ser inventado pelo desenvolvedor.
**Dados que faltam (ver `docs/05-OPERATIONS/P79/REGISTRO_CAMPO_SOUZA_MESTRINHO_TEMPLATE.md`):** resposta da pergunta-âncora; fluxo real (passos/responsáveis/esperas); estados reais de parada; dependências "quem pergunta para quem"; gargalos; tempos que importam; unidade operacional de fato; diferença processo descrito × executado.
**Ação:** aplicar o template em 1+ visitas reais à Souza Mestrinho; após registro aceito, liberar a Fase 1 do P80 (modelo conceitual, ainda sem código) e o P83 (Unidade Operacional). Ver `docs/07-MILESTONES/P82_O_CAMPO_REAL.md` (gate do P82) e `docs/02-PRODUCT/CURRENT_PRODUCT.md`.

## "Atlas" citado no programa P80 não foi encontrado no repositório

**Prioridade:** Média
**Descrição:** o P80 (Parte 14) lista "Atlas" entre os componentes a mapear; a busca em `sistema/src`, `docs/` e raiz não encontrou nenhum arquivo/engine chamado "Atlas". Possível referência a conceito futuro ou a doc de outro nome (`MAPS_COMPLETO_DA_APLICACAO.md`, `ARQUITETURA_DA_MEMORIA_OPERACIONAL.md` são os candidatos de nome mais próximo).
**Ação:** confirmar com o fundador o que "Atlas" designa antes de qualquer uso em arquitetura.

## P78 — acompanhamento cognitivo: persistin das descobertas e pergunta viva não calibradas ao vivo

**Status:** Aceito (decisão registrada — não é bug)
**Prioridade:** Média
**Descrição:** as descobertas P77 passaram a ser persistidas em `MemoriaCognitiva` (tipo `descoberta`) e a Pergunta Viva pode nascer delas (quando nenhuma regra de palavras fecha). Isso ainda não foi exercitado em produção: (a) se a descoberta persistida tiver `versao` repetida ou falhar parcialmente, o histórico de evolução pode ficar com duplicações leves (a persistência é idempotente por versão, mas não universo); (b) a pergunta viva derivada ("…você descobriu algo novo desde então?") pode parecer repetida para quem responde várias vezes. Epistemologia preservada (SABEMOS/ACREDITAMOS/INVESTIGANDO) — sem IA.
**Ação:** validar em uma sessão real de prod. Se a pergunta soar mecânica, refinar contexto da descoberta sem generalizar.

## Deploy/verificação do P78 em produção pendente

**Status:** Pendente (requer acesso de produção da Ponte)
**Prioridade:** Alta
**Descrição:** o P78 (ritmo 12s + persistência de descobertas + pergunta viva) está implementado e passando typecheck/build, mas ainda não foi commitado/ push/deployed nem verificado ao vivo (`/api/health`, `/dashboard`, `/conversa`, `/assistente` + uma conversa real).
**Ação:** após autorização do usuário, fazer commit, push e deploy pelo procedimento padrão; registrar commit e deploy no milestone P78.

## P74 — conversa humana: surpresa e contradições não calibradas com empresários reais

**Status:** Aceito (decisão — não é bug)
**Prioridade:** Média
**Descrição:** as novas camadas conversacionais (`ABERTURAS_NATURAIS`, `HIPOTESE_MUDOU`, `SURPRESA_DISCRETA`, `contradicaoDurante`) são determinísticas, mas nunca foram observadas com empresários reais. É possível que: (a) a abertura natural "Tem uma curiosidade minha." ou "Parece simples, mas..." precede uma contrapergunta e soe fora de tom para alguns; (b) `contradicaoDurante` dispare tensões (crescimento × dependência) que não façam sentido para todas as combinações de resposta; (c) "a hipótese mudou" pareça exagerada cedo na conversa, quando ainda há pouca evidência.
**Ação:** observar os primeiros Founders. Se a fala parecer artificial, repetir o padrão do P72/P73: refinar regras (filtros, palavras) sem generalizar — nunca usar IA para gerar falas.

## Leitura cognitiva e Retrato V5 (P72+P73): relações determinísticas, não calibradas

**Status:** Aceito (decisão registrada — não é bug)
**Prioridade:** Baixa
**Descrição:** `gerarLeituraCognitiva` (P72) e o Retrato V5 (P73) produzem relações, contradições e uma frase inesquecível por regras determinísticas sobre as respostas. Não foram calibradas com dados reais: é possível que para certas combinações de respostas a frase padrão ("A empresa está funcionando, mas ainda não está aprendendo") apareça com frequência, ou que relações se repitam entre empresas semelhantes.
**Ação:** observar as primeiras sessões reais. Se a frase/padrão começar a se repetir entre Founders, refinar as regras.

## Contradição "quer crescer × delegar" pode não disparar sem palavras-chave exatas (P72)

**Status:** Aceito (não é bug)
**Prioridade:** Baixa
**Descrição:** as relações e contradições dependem de palavras-chave normalizadas (ex.: "depende de mim", "crescer", "falta de tempo"). Respostas muito livres (campo "Minha situação é diferente") podem não casar com nenhuma regra, deixando o Retrato com apenas a frase padrão.
**Ação:** revisitar a cobertura das regras quando houver volume de respostas abertas reais.

## Soft Delete incompleto

**Status:** Aceito (decisão de escopo registrada — não é bug)
**Prioridade:** Baixa
**Descrição:** a contrapergunta (P71) aparece como parte da fala da Ponte após a resposta ("Quando você diz que a empresa para sem você... fala das decisões ou da operação?"), provocando reflexão sem bloquear o fluxo. Não existe campo de resposta para ela — isso seria uma nova interação/feature, fora do escopo do programa de experiência (que não adiciona funcionalidades).
**Ação:** observar nos testes com Founders se a contrapergunta gera reflexão como previsto. Se houver evidência de que o empresário quer responder ali, evoluir para uma interação real em programa futuro.

## Ritmo cognitivo usa hash estável, não calibrado (P70+P71)

**Status:** Aceito (não é bug)
**Prioridade:** Baixa
**Descrição:** o sorteio de ritmo (recompensa/silêncio/pensar em voz alta/mistério) é determinístico por hash (pergunta + resposta normalizada). A distribuição (silêncio ~20%, mistério ~20%, pensar em voz alta ~20%) não foi calibrada com dados reais.
**Ação:** calibrar após observar as primeiras conversas reais — ajustar pesos se silêncio parecer excessivo ou insuficiente.

## Soft Delete incompleto

**Status:** Pendente
**Prioridade:** Alta
**Descrição:** Parte dos models do Prisma não possui campo `deletedAt`. Duas auditorias reportaram listas diferentes e inconsistentes entre si — antes de corrigir, é necessário gerar uma lista real e completa direto do `schema.prisma` (não confiar em listagem gerada por IA sem conferência manual).
**Ação:** rodar `grep -L "deletedAt" **/*.prisma` ou revisão manual do schema, listar todos os models e seu status, então corrigir os que deveriam ter e não têm.
**Sprint:** pode ser corrigido em paralelo, não precisa de sprint dedicada.

## HistoricoSinal com nomenclatura técnica, não semântica

**Status:** Aceito (não é bug)
**Prioridade:** Baixa, congelado até Fase 2
**Descrição:** nomes como `clientes-sem-contato` não seguem a convenção semântica formal de `DomainEvent`. Ver `04-DECISIONS/ADR/ADR-001-historico-sinal-vs-domain-event.md`.
**Ação:** nenhuma agora.

## Zero cobertura de teste automatizado

**Status:** Pendente, prioridade proporcional à fase
**Prioridade:** Média
**Descrição:** nenhum teste automatizado no repositório.
**Ação recomendada:** testes de fumaça mínimos em autenticação e transações financeiras (maior risco silencioso) — não uma suíte completa, que seria sofisticação prematura para esta fase.

## README.md é o template padrão do projeto

**Status:** Resolvido em 2026-07-13
**Prioridade:** Baixa
**Descrição:** README não documentava o projeto real.
**Ação:** README raiz agora aponta direto para `docs/00-START-HERE.md`, ponto de entrada do Sistema Operacional de Engenharia. Nenhum conteúdo de negócio foi adicionado ao README — ele só direciona.

## Gap de Row Level Security confirmado (auditoria de patrimônio intelectual, 2026-07-13)

**Status:** Pendente
**Prioridade:** Alta
**Descrição:** `sistema/prisma/rls-policies.sql` habilita RLS em 11 tabelas, mas só cria a policy `empresa_isolamento` em 8 delas. `empresas`, `contatos` e `etapas_implantacao` têm RLS habilitado sem nenhuma policy — dependendo da role de conexão do Prisma, isso pode significar acesso bloqueado (se a role respeita RLS) ou RLS simplesmente inofensivo (se a role usada, como `service_role` do Supabase, ignora RLS por padrão). `HistoricoSinal` não tem RLS habilitado de forma nenhuma.
**Ação:** confirmar qual role o Prisma usa para conectar; criar as policies faltantes; decidir se `HistoricoSinal` precisa de RLS.
**Detalhe técnico completo:** `../08-KNOWLEDGE/ENGINEERING_KNOWLEDGE.md`.

## Wrapper de tenant guard (`prismaSeguro`) existe mas não está conectado

**Status:** Pendente
**Prioridade:** Alta
**Descrição:** `sistema/src/lib/prisma-tenant-safe.ts` define um cliente Prisma estendido que detecta queries multi-tenant sem `empresaId`. Nenhum dos 7 services do projeto o importa — todos usam o cliente Prisma direto (`@/lib/prisma`). O "segundo nível de proteção" descrito no comentário do próprio arquivo não está, de fato, rodando.
**Ação:** decidir se os services devem migrar para `prismaSeguro`, ou se o arquivo deve ser removido caso a abordagem tenha sido abandonada — não deixar código morto que sugere uma garantia que não existe.
**Detalhe técnico completo:** `../08-KNOWLEDGE/ENGINEERING_KNOWLEDGE.md`.

## Soft delete — lista real confirmada por inspeção direta do schema (não mais "rodar grep depois")

**Status:** Parcialmente resolvido — dado real levantado, decisão de correção ainda pendente
**Prioridade:** Alta
**Descrição:** confirmado contra `schema.prisma`: têm `deletedAt` — Cliente, Implantacao, Lead, Tarefa, Transacao (5 de 12 models). Não têm — Empresa, Usuario, Contato, EtapaImplantacao, Historico, ConfiguracaoEmpresa, HistoricoSinal (7 de 12 models).
**Ação:** decidir quais dos 7 são exceção legítima (ex.: Empresa é a raiz do tenant; Historico/HistoricoSinal são logs) e quais são lacuna real a corrigir.
**Detalhe técnico completo:** `../08-KNOWLEDGE/ENGINEERING_KNOWLEDGE.md`.

## Sistema não modela um usuário "Apoiador" fora do conceito de empresa/tenant

**Status:** Parcialmente resolvido em 2026-08-02 (P57B) — números de pertencimento criados
**Prioridade:** Média
**Descrição:** desde `ADR-003` (2026-07-14), a jornada do usuário prevê um estágio "Apoiador" — alguém que completou o Diagnóstico mas ainda não é Fundador, sem necessariamente ter uma "Empresa" cadastrada no sentido atual do schema (multiempresa, papéis ADMIN/GESTOR/MEMBRO). Hoje o sistema só reconhece usuários dentro de uma empresa já criada. O P57B materializou o **número de pertencimento** (`numeroApoiador`/`numeroFundador` na `Empresa`, alocação na criação de conta, exibição em `/minha-empresa-hoje`, `/fundador` e `/tornar-se-fundador`). Ainda não existe um registro "Apoiador" leve independente de Empresa para quem faz o diagnóstico sem criar conta.
**Ação:** evoluir quando houver evidência de que o registro leve é necessário (fase operacional). Ver `07-BUSINESS/JORNADA_APOIADOR.md` e `P57B_FOUNDER_E_PERTENCIMENTO.md`.
**Detalhe estratégico completo:** `04-DECISIONS/ADR/ADR-003-ecossistema-publico-vs-plataforma-cognitiva.md`.

*(Adicionar uma entrada por problema identificado, com status, prioridade e ação.)*

## P51/P55/P56 — produção sincronizada (deploy resolvido)

**Status:** Resolvido em 2026-08-02 (P56) — produção == `main`
**Prioridade:** ~ (era Altox, bloqueava validação com Founder real)
**Descrição:** produção (`https://ponte-digital.vercel.app`) estava presa em P47.1/`1242564`. No P56 foi executado o deploy de produção via CLI Vercel (conta `pontedigitalsc-1314`, equipe `ponte-digital1`, projeto `ponte-digital`), publicando `main`/`ca4a099` (contém P50–P55). Migrations verificadas como "up to date" (5/5). A partir deste marco, `main` é a fonte da verdade em produção.
**Ação:** encerrado. Para futuros deploys: `npx vercel deploy --prod --yes --scope ponte-digital1` (na raiz do repo) ou Git-integration da Vercel.

## Conflito de URL de produção (documentação)

**Status:** Reconciliado em 2026-08-02 (P56) — URL oficial é `http://ponte-digital.vercel.app`
**Prioridade:** Média (documental)
**Descrição:** `OPS-INFRASTRUCTURE.md` e outros docs citam `https://pontedigital.com.br` como produção, mas o domínio personalizado não responde ao health check; a URL de produção real e ativa é `https://ponte-digital.vercel.app` (projeto `ponte-digital`, equipe `ponte-digital1`).
**Ação:** concluído — URL oficial registrada. Vincular `pontedigital.com.br` fica como pendência operacional (ver abaixo).

## Alias real de produção — `pontedigital.vercel.app` (sem hífen)

**Status:** Registrado em 2026-08-14 (P96 — verificação de produção)
**Prioridade:** Baixa (documental)
**Descrição:** na verificação pós-deploy de P96, `https://ponte-digital.vercel.app` (com hífen, referenciada em docs como URL oficial) responde **404** para `/`, `/api/health`, `/favicon.svg` e assets; o alias vivo e saudável é **`https://pontedigital.vercel.app`** (sem hífen — health 200, favicon novo 200, logo nova presente no HTML). Docs de P86/P88/P90/P91/P92 já usam a forma sem hífen.
**Ação:** atualizar as referências com hífen (`CURRENT_PRODUCT.md`, `CHANGELOG_OFICIAL.md`, `FOUNDATION.md`, `PRODUCTION_CERTIFIED_V1.md`, `INICIO_DA_OPERACAO.md`, `FOUNDER_V1_FREEZE.md`, `HISTORIA_DA_PONTE_DIGITAL.md`, `KNOWN_ISSUES.md` acima) para `https://pontedigital.vercel.app` na próxima rodada de auditoria documental.

## Domínio personalizado `pontedigital.com.br` — pendência operacional

**Status:** Pendente (adiado para a fase operacional — decisão do usuário 2026-08-02)
**Prioridade:** Baixa na fase atual (URL da Vercel é oficial)
**Descrição:** `vercel domains add pontedigital.com.br` → `domain_already_exists` (o domínio está sob outra conta Vercel) e o DNS atual aponta para um hosting antigo (`186.202.135.240`, nameservers `ns1/ns2.pontedigital.com.br`).
**Ação:** quando desejado: (1) transferir/aliar o domínio para a equipe `ponte-digital1` na conta Vercel que o possui; (2) no provedor DNS atual, apontar `@` → A `76.76.21.21` e `www` → CNAME `cname.vercel-dns.com`; (3) vincular o domínio ao projeto `ponte-digital`. Registrar também o e-mail profissional (ex.: `contato@ponte-digital.com.br` ou equivalente) após a configuração.

## P51 — ETAPAS que exigem validação com usuário real (ETAPAS 6 e 12)

**Status:** Pendente — depende do primeiro Founder usar a plataforma
**Prioridade:** Alta
**Descrição:** ETAPA 6 (cronometrar perfis reais: lavagem, barbearia, corretor, oficina, clínica, loja) e ETAPA 12 ("o primeiro Founder usa sem ajuda do desenvolvedor") só podem ser confirmadas com um empresário real usando a versão publicada. A auditoria de código (P51 Lotes A-D) cobriu o que é verificável por código: build limpo, typecheck limpo, `/atendimento` no menu, caixa com valores reais, conversa sem jargão, diagnóstico sem percentuais fixos, recomendação com riscos/esforço visíveis.
**Ação:** após o deploy, o usuário valida com o primeiro Founder e marca as ETAPAS 6/12 no `FOUNDER_V1_CHECKLIST.md` e no `FOUNDER_READINESS_CHECKLIST.md` (58 itens — Seções A/G dependem de deploy, CI, domínio e política de dados).

## P51 — rotas de ERP legadas fora do menu Founder

**Status:** Aceito por ora (decisão de produto pendente)
**Prioridade:** Baixa
**Descrição:** `/dashboard`, `/crm`, `/tarefas` e `/implantacoes` seguem acessíveis por URL mas não aparecem na sidebar Founder (grupos "Sua empresa / Consultar / Aprender / Ajustes"). Não são links quebrados; são telas fora do escopo Founder V1. O checklist "rotas órfãs" (Seção E) pode exigir decisão de desligá-las ou mantê-las com gate de módulo.
**Ação:** decidir em próxima revisão se essas rotas são removidas, bloqueadas por módulo ou deixadas como estão.

## P58 — Foundation Freeze Operacional em vigor

**Status:** Resolvido em 2026-08-02 (P58) — formalizado como contrato operacional
**Prioridade:** ~
**Descrição:** a partir do P58 nenhuma funcionalidade é criada por ideia interna; toda evolução nasce de comportamento, pedidos, dificuldades e decisões dos Founders. Estabilidade, segurança, qualidade de experiência e segurança da IA congeladas como baseline (regra _"Com base no que entendemos..."_).
**Ação:** ver `07-MILESTONES/P58_OPERATION_FREEZE_V1.md`. A entrada "Sistema não modela usuário Apoiador" (acima) é endereçada pelo P57B (números Apoiador/Fundador).

## Auditoria P59–P63 — Retrato nunca chegava ao empresário (P0, corrigido)

**Status:** Resolvido em 2026-08-03 (auditoria P59–P63)
**Prioridade:** Alta (crítica — bloqueava a entrega de valor central de P59)
**Descrição:** confirmado ao vivo em produção: a última resposta da primeira conversa marcava `concluida=true` em `responder()` (`conversation-engine.ts`); o frontend então chamava `POST /api/conversa/finalizar`, que exige `concluida: false` e lançava `BUSINESS_RULE_ERROR "Conversa já finalizada"` — o Retrato Estratégico (e a revelação pós-conversa) nunca era exibido e o usuário ficava preso na última pergunta. Comportamento existia desde P57A (`e2eb8f9`), não era regressão da V2.
**Ação:** `responder()` não marca mais `concluida=true` (a finalização é responsabilidade exclusiva de `/finalizar`); `obterEstado` reporta `concluida` quando não há mais pergunta (etapa nula); GET `/api/conversa` reapresenta o Retrato regerado das respostas para quem retorna (`retomando: true`) com botão "Iniciar nova sessão" (`?nova=1` gera novo token). Ajustado também o cliente `conversa/page.tsx`, que ficava preso em loading quando `concluida=true`.

## Auditoria P59–P63 — Clareza Gerada descartada no funil anônimo (corrigido)

**Status:** Resolvido em 2026-08-03
**Prioridade:** Alta
**Descrição:** o check-in de clareza (P59) mostrava sucesso ao anônimo mas descartava a evidência (`gravado:false, motivo:sem-conta`), e o componente afirmava "Sua percepção fica guardada" mesmo sem gravar. O funil principal é anônimo → a percepção mais importante do ciclo se perdia.
**Ação:** novo `engine/clareza-engine.ts` — a resposta fica pendente na conversa (`respostas.__clareza`) e é registrada como `SinalValor CLAREZA_GERADA` assim que a conta existe (em `/api/auth/criar-conta` e em `/api/conversa/finalizar`). O componente `clareza-checkin.tsx` agora informa honestamente quando a percepção ficará pendente.

## Auditoria P59–P63 — P61 feedback bypassava o ciclo de aprendizado (corrigido)

**Status:** Resolvido em 2026-08-03
**Prioridade:** Alta
**Descrição:** o feedback de uma decisão registrada em `/centro-decisao` criava `FeedbackAcao` diretamente, sem passar por `processarFeedback`/`registrarFeedback` — não gerava evidência, memória cognitiva nem fortalecimento/enfraquecimento de hipóteses. O Motor Cognitivo não aprendia com as decisões do empresário.
**Ação:** `PATCH /api/centro-decisao/decisoes/[id]` agora chama `processarFeedback` (ciclo completo: feedback → evidência → memória → hipótese → evento).

## Auditoria P59–P63 — P62 sem caminho CANDIDATO→VALIDADO (corrigido)

**Status:** Resolvido em 2026-08-03
**Prioridade:** Média
**Descrição:** a promoção de Pergunta Aberta criava `ConhecimentoColetivo` apenas como `CANDIDATO` e não existia nenhum `conhecimentoColetivo.update` no código — nada jamais virava `VALIDADO` e `obterPadroesColetivos` retornava vazio para sempre. A Inteligência Coletiva era só estrutura.
**Ação:** `engine/inteligencia-coletiva.ts` ganhou `listarConhecimentoColetivo`, `atualizarStatusConhecimento` e `descartarConhecimento`; nova rota `PATCH|DELETE /api/painel-do-fundador/conhecimento/[id]` (ADMIN) e seção "Descobertas aguardando validação" no Painel do Fundador.

## Auditoria P59–P63 — P63 métricas divergentes do doc (corrigido)

**Status:** Resolvido em 2026-08-03
**Prioridade:** Média
**Descrição:** "empresas com retorno" contava empresas com ≥2 conversas em qualquer período, não "retorno em 7 dias" como o doc P63 prometia. Faltavam taxa de conclusão de sessão e taxa de conversão Apoiador→Fundador.
**Ação:** `engine/operacao-founder.ts` agora calcula retorno real dentro de janela de 7 dias a partir da primeira sessão e expõe `taxaConclusaoSessao` e `taxaConversaoApoiadorParaFundador` no painel.

## Auditoria P59–P63 — Bloqueador nº 1: não existe mecanismo de retorno (resolvido por P64)

**Status:** Resolvido em 2026-08-03 (P64)
**Prioridade:** Alta (bloqueador nº 1 da auditoria — a primeira sessão não virava relação)
**Descrição:** a auditoria concluiu "não existe mecanismo de retorno/evolução": a primeira sessão entregava o Retrato, mas nada no produto criava ou capturava o retorno; o "Depois de 7 dias" do Protocolo Founder 1–10 era só manual (WhatsApp); `EventoAtivacao.PRIMEIRO_RETORNO` existia no enum e nunca era gravado.
**Ação:** P64 (O Retorno) — finalizar a conversa agenda o retorno (7 dias, `Conversa.retornoDisponivelEm`); ao voltar, `/conversa` mostra o check-in de 1 minuto _"O que aconteceu depois da nossa conversa?"_ junto do Retrato (sem bloquear); a resposta vira `SinalValor RETORNO_7_DIAS` + `EventoAtivacao.PRIMEIRO_RETORNO`; funil anônimo preservado (pendência `__retorno` → conta); Painel do Fundador ganha `retornosRegistrados`. Ver `docs/07-MILESTONES/P64_O_RETORNO.md`.

## P70 — Primeira Sessão Estratégica V3: perguntas removidas do fluxo (compatibilidade preservada)

**Status:** Monitorar (compatibilidade intencional)
**Prioridade:** Baixa
**Descrição:** P70 removeu 10 IDs de pergunta do fluxo (`empresa.nome`, `empresa.oque`, `empresa.haquanto`, `empresario.quem`, `historia.nascer`, `historia.momento`, `rotina.pressao`, `historia.mudanca`, `frente.diferente`, `frente.surpresa`). Conversas anteriores já gravadas continuam sendo regeradas com fallbacks (o Retrato não quebra). `identity-engine.ts` lê `dados['empresa.segmento']`/`empresa.faturamento`/`empresa.funcionarios` que nunca existiram no fluxo atual — queda em null, sem erro.
**Ação:** nenhuma agora — observar se o novo fluxo (16 perguntas, 7 blocos) gera hipóteses mais sustentadas; decidir limpeza dos IDs órfãos quando houver evidência. Ver `docs/07-MILESTONES/P70_PRIMEIRA_SESSAO_ESTRATEGICA_V3.md`.

## P67 — `historia.orgulho` fora do fluxo V4 (alteração deliberada)

**Status:** Aceito (alteração deliberada, a monitorar para P68)
**Prioridade:** Baixa
**Descrição:** o escopo P67 aprovado definiu exatamente 14 perguntas núcleo em 4 blocos (sessão V4). Para honrar os 10–14, `historia.orgulho` saiu do fluxo ativo. O ID permanece vivo e null-safe nas engines (hipóteses, interpretações, relações, memória evolutiva) — o Retrato regea sem ela. Ao transformar perguntas de `texto` em `selecao`, os sinais por palavras-chave foram reconduzidos pelos rótulos (ex.: "quase sozinha" → delegação; "eu mesmo" → sobrecarga; "confio no meu instinto" → intuição). Além disso, as devolutivas de fim de bloco agora esperam blocos V4 (`atual/peso/evolucao/atencao`) e nunca os antigos `momento/decisao/clientes/...` — se uma conversa persistida antiga regerar devolutiva com bloco antigo, cai no fallback `obterReacao('')`.
**Ação:** reintroduzir `historia.orgulho` (ou equivalente de pertencimento) nas sessões de retorno do P68, quando o empresário já tem história; verificar no deploy se conversas antigas persistidas ainda geram devolutiva coerente. Ver `docs/07-MILESTONES/P67_EXPERIENCIA_COGNITIVA_DE_CONVERSA_V1.md`.

## P68 — ciclo rico da decisão representado nos campos `Json`, não em enum de 7 estados (desvio deliberado)

**Status:** Aceito (decisão de implementação, documentada)
**Prioridade:** Baixa
**Descrição:** o spec da Parte 2 pedia 7 estados (`IDEIA`, `EM_ANALISE`, `DECIDIDA`, `EM_EXECUCAO`, `RESULTADO_PENDENTE`, `CONCLUIDA`, `APRENDIZADO_GERADO`). Decisão do projeto: **manter os 4 estados existentes** (`PENDENTE`/`EM_ANDAMENTO`/`CONCLUIDA`/`ABANDONADA`) e expressar o ciclo rico (origem, contexto, hipótese, critério de sucesso, aprendizado) nos campos `Json` já existentes (`impactoEsperado`/`resultado`). A decisão acompanhada nasce `PENDENTE` com a Origem/Contexto/Hipótese/Lacunas em `impactoEsperado` e evolui no Centro de Decisão como qualquer outra. Motivo: Fase V4 Founder (prioridade é aprendizado e usuário real sobre arquitetura rara); 7 estados exigiriam migration, replantar o PATCH e migrar dados com zero valor ao empresário nesta fase.
**Ação:** rever quando houver evidência de que o empresário usa o ciclo de decisão de verdade — pode virar enum formal sem quebrar dados (o `Json` já carrega o conteúdo). Ver `docs/07-MILESTONES/P68_CICLO_DE_DECISAO_EMPRESARIAL.md` §5.

## P68 — Parte 4 (loop automático "você tomou aquela decisão?") adiada

**Status:** Pendente (decisão consciente de adiar — monitorar)
**Prioridade:** Baixa
**Descrição:** o spec previa a Ponte perguntar "você tomou aquela decisão?" após X dias (e "o que aconteceu?" / "o que está impedindo?"). Foi adiado porque (a) seria um mecanismo temporal novo, fora do escopo "conectar o que já existe" desta sprint; (b) a hipótese precisa de evidência de que as decisões acompanhadas estão sendo usadas antes de construir o pulso. O estado "acompanhamento" já nasce gravado (origem `ASSISTENTE`), então o dado para o loop futuro já existe.
**Ação:** medir taxa de decisões acompanhadas que chegam a `resultado` e o valor percebido (PATCH "essa reflexão ajudou você a decidir?") antes de decidir construir o loop. Ver `docs/07-MILESTONES/P68_CICLO_DE_DECISAO_EMPRESARIAL.md` §6.

## P69 — abertura "antes de qualquer módulo" acontece no primeiro bloco da home (escolha de implementação)

**Status:** Aceito (decisão de implementação, documentada)
**Prioridade:** Baixa
**Descrição:** o spec pede que, ao abrir a Ponte, "nunca mostrar dashboard primeiro" — o empresário deve encontrar a agenda inteligente antes de qualquer módulo. Implementação: a `AberturaDoDia` é renderizada como o **primeiro bloco da própria home** (que é onde o usuário cai após login), e o Ritual Diário (que era o primeiro bloco) desceu. Isso atende o princípio sem criar uma tela/rota nova (fiel à regra "sem novas telas/módulos" e ao escopo enxuto da fase). A hipótese de uma página de abertura dedicada permanece como alternativa futura se houver evidência de que o primeiro bloco não é suficiente.
**Ação:** monitorar no deploy se o empresário percebe a abertura antes do painel; se a métrica de retorno semanal não subir, considerar abertura dedicada. Ver `docs/07-MILESTONES/P69_CONVERSA_PERMANENTE.md`.

## P69 — motor de continuidade com limiares determinísticos (sem calibração com dados reais ainda)

**Status:** Aceito (a monitorar)
**Prioridade:** Baixa
**Descrição:** os limiares da Agenda Inteligente (decisão sem retorno ≥ 3 dias → Alta ≥ 7; hipótese ativa por impacto; evolução ≥ 7 dias) são regras determinísticas escolhidas por bom senso, ainda **sem calibração com uso real**. Podem mostrar assuntos cedo demais (insistência) ou tarde demais (assunto esfriar). As regras "nunca repetir", "nunca perguntar o já respondido" e "nunca insistir em encerrado" são garantidas pela seleção (decisões vivas ≥ 3 dias, hipóteses ativas, evolução só quando há continuidade) — mas o volume/valor percebido ainda não foi medido.
**Ação:** medir engajamento da abertura (cliques em "Conversar agora", taxa de retorno semanal) antes de ajustar limiares. Ver `docs/07-MILESTONES/P69_CONVERSA_PERMANENTE.md` §6.

## P69.5 — "conectar fatos distantes" limitado aos dados que já existem (decisões + hipóteses)

**Status:** Aceito (versão fundacional — a monitorar)
**Prioridade:** Baixa
**Descrição:** o spec ideal descreve a Ponte ligando fatos de conversas separadas (ex.: conversa 1 "quero contratar", conversa 4 "estou sem caixa", conversa 7 "quero abrir outra unidade"). A versão fundacional do P69.5 implementa a **Conexão** de forma determinística sobre os dados que já existem de forma estruturada — decisão em aberto + hipótese ativa, ou decisões empilhadas ("talvez exista uma ordem mais segura para essas decisões"). A correlação por tema entre respostas livres de conversas diferentes ainda não é feita (exigiria análise de texto por tema, fora do escopo "conectar o que já existe" desta fase).
**Ação:** quando houver volume de conversas reais, avaliar conectar respostas por tema (palavras-chave por categoria, ex.: contratação × caixa × expansão) para reforçar a hipótese de "ordem segura de decisões". Ver `docs/07-MILESTONES/P69_5_PRESENCA_COGNITIVA_PERMANENTE.md` §2.3.



