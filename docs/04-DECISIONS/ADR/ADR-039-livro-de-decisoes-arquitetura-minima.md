# ADR-039: Livro de Decisões — arquitetura mínima sobre as estruturas existentes

**Data:** 2026-11-29
**Status:** Aceita pela fundadora em 22/12/2026; implementada na P108 (migration 019) — sem tabela nova

## Contexto

A P107 pede conectar Contexto → Recomendação → Decisão → Ação → Resultado → Feedback sem criar um módulo novo nem um sistema de tarefas disfarçado. Auditoria dos modelos existentes (código e banco local, 29/11/2026):

| Modelo | Situação | Finalidade original | Destino proposto |
|---|---|---|---|
| `AcaoCognitiva` | Em uso (grava em 4 arquivos, lê em 10; centro de decisão) | Ação/decisão sugerida pelo motor | Centro do Livro: recomendação → decisão → ação, por `status` |
| `FeedbackAcao` | Em uso (FK para `AcaoCognitiva`) | Avaliação da ação pelo empresário | Feedback |
| `Outcome` | Em uso; **sem FK** para a ação (só `evidenciasIds`) | Resultado observado | Resultado — falta o vínculo com a ação |
| `AuditoriaRecomendacao` | Em uso; `recomendacaoId` texto livre | Trilha de recomendações | Patrimônio do Sistema (qualidade do conselho) |
| `DecisaoSinal` | **Desconectado** (0 escritas) | Ligar decisão (`AcaoCognitiva`) aos sinais que a motivaram | Evidência utilizada — pronto para uso |
| `CasoReal` | **Desconectado**; `empresaId` opcional | Caso curado (contexto, problema, ação, resultado, aprendizado) | Patrimônio Coletivo **futuro**; não ativar agora |
| `OnboardingDecisao` | **Desconectado**; ligado a `Implantacao` | Decisões da implantação do serviço (entrega), não do negócio | Fora do Livro; preservar |
| `interacoes_ia` (P107-C) | Novo | Resposta exibida, com proveniência | Origem textual de uma recomendação |
| `contexto_empresa` (P107-D) | Novo | Contexto com origem | Contexto da decisão |

Nenhuma tabela é apagada por estar vazia.

## Decisão proposta

Reusar `AcaoCognitiva` como registro da decisão, separando os momentos pelo estado e por datas — sem misturar:

1. **Recomendação**: `AcaoCognitiva` criada a partir de uma `InteracaoIa` (`interacoes_ia.acaoCognitivaId`) ou do motor; estado `RECOMENDADA`. Uma resposta da IA só vira recomendação quando identificada explicitamente.
2. **Decisão humana**: o empresário aceita, adapta ou recusa → `decididaEm`, `decididaPorId`, `decisao` (ACEITA | ADAPTADA | RECUSADA). Recusa também é conhecimento.
3. **Ação**: execução (`EM_EXECUCAO` / `CONCLUIDA` / `ABANDONADA`). Executar não é ter dado certo.
4. **Resultado**: `Outcome` ganha `acaoCognitivaId` (FK opcional). Resultado observado não prova causa: guardar `atribuicao` (SUGERIDA pelo sistema | CONFIRMADA pelo empresário).
5. **Feedback**: `FeedbackAcao` (já ligado). Feedback positivo ≠ eficácia.
6. **Evidência**: `DecisaoSinal` + snapshot dos nomes das chaves de `contexto_empresa` usadas.

Mudanças de schema necessárias (uma migration pequena): `AcaoCognitiva.decididaEm`, `decididaPorId`, `decisao`; `Outcome.acaoCognitivaId`, `atribuicao`. Eventos de domínio com chave de idempotência: `DecisaoTomada:{acaoId}`, `ResultadoRegistrado:{outcomeId}`.

## Três patrimônios

- **Individual**: tudo acima, por `empresaId`, com RLS + guard multiempresa.
- **Coletivo**: `CasoReal` só a partir de casos VALIDADOS e com consentimento; anonimização real (remover nome não basta: nicho raro + município + porte identificam). Desligado nesta fase; sem benchmarks com poucos Founders.
- **Sistema**: `AuditoriaRecomendacao` + `interacoes_ia.avaliacao` + taxa de decisão/execução/resultado. Mede o conselho, não a empresa.

## Alternativas consideradas

- **Tabela nova `decisoes`**: rejeitada por ora; duplicaria `AcaoCognitiva`, que já está em uso no centro de decisão.
- **Usar `OnboardingDecisao`**: rejeitada; pertence à implantação do serviço.
- **Ativar `CasoReal` já**: rejeitada; viraria inteligência coletiva prematura.

## Consequências

- O Livro nasce sobre o que já funciona, com uma migration pequena.
- Risco: `AcaoCognitiva` acumula semânticas; mitigado com estados explícitos e testes de transição.
