# Backup e restauração — Ponte Digital (P106-F)

## O que o Supabase oferece (conferido em 29/11/2026, docs oficiais)

| Plano | Backup automático | Observação |
|---|---|---|
| Free | Não incluído | O Supabase recomenda exportar regularmente com `supabase db dump` e guardar fora |
| Pro | Diário, 7 dias | Restaura para o horário do backup (pode perder até 24h) |
| PITR (adicional pago, Pro+) | Contínuo | Contratação depende de aprovação (P106 §21) |

O backup do banco **não inclui arquivos do Storage** (a Ponte não usa Storage hoje).

## O que um backup do banco protege — e o que não (P107)

| Item | `pg_dump` do schema `public` | Como proteger o resto |
|---|---|---|
| Tabelas da aplicação (empresas, conversas, interacoes_ia, contexto_empresa, eventos…) | Sim | — |
| Schema, índices, RLS ligado (`relrowsecurity`) | Sim | — |
| Políticas e privilégios (GRANT/REVOKE) das tabelas | Sim, com `--no-owner` os donos mudam | Reaplicar 013 e rodar `verificar-rls.sql` |
| Roles e senhas (`anon`, `authenticated`, roles próprias) | **Não** | Gerenciadas pelo Supabase |
| Usuários do Supabase Auth (schema `auth`) | **Não** | Backup do projeto Supabase (plano Pro) ou `supabase db dump` do schema auth |
| Storage (arquivos) | **Não** (não usado hoje) | — |
| Configurações externas (Auth, SMTP, Data API, variáveis da Vercel) | **Não** | Anotar no `P106-PASSO-A-PASSO.md`; nunca guardar segredos em arquivo do repositório |

Sem o schema `auth`, um banco restaurado tem empresas cujos usuários não conseguem entrar. A reconciliação (`scripts/reconciliar-cadastros.mjs`) mostra exatamente quais.

## Objetivos de recuperação (fase de validação)

- **RPO (perda máxima aceitável):** 24 h com backup diário (Pro); no plano Free, vale o último `pg_dump` manual. Antes de qualquer migration: backup imediato (RPO ≈ 0 para aquela mudança).
- **RTO (tempo para voltar):** até 2 h, restaurando num projeto novo e apontando as variáveis.
- **Proteção do arquivo:** contém dados de clientes. Pasta com acesso restrito, nunca no repositório nem em conversa; `sha256sum` anotado para conferir a integridade antes de restaurar.

## Rotina recomendada (sem custo adicional)

Antes de **qualquer** migration em produção e, no mínimo, semanalmente:

```bash
# Use a DIRECT_URL (porta 5432), nunca a URL do pooler. Não cole a senha em arquivos.
pg_dump "$DIRECT_URL" -Fc --no-owner -f ponte-AAAA-MM-DD.dump
```

Guardar o arquivo fora do computador (ex.: Google Drive da empresa, pasta restrita). O arquivo contém dados de clientes: trate como confidencial.

## Restauração (sempre em banco NOVO primeiro)

1. Criar um projeto/banco vazio (staging ou local). **Nunca** restaurar por cima de produção sem decisão explícita.
2. `pg_restore -d "<URL do banco novo>" --no-owner ponte-AAAA-MM-DD.dump`
3. Conferir: contagem de linhas das tabelas principais; `psql -f sistema/scripts/verificar-rls-ci.sql` (RLS continua ligado); `node sistema/scripts/verificar-role-app.mjs`.
4. Só então decidir se o banco restaurado substitui o atual (apontando `DATABASE_URL`/`DIRECT_URL`).

## Ensaio feito em 29/11/2026 (banco local, dados sintéticos)

- `pg_dump -Fc` → 252 KB; `pg_restore` em banco vazio sem erros.
- Contagem de linhas idêntica nas 63 tabelas; 0 tabelas sem RLS após restaurar; eventos, dead_letters e rate_limits restaurados.
- **Não validado:** restauração a partir de backup do Supabase real (sem acesso ao projeto).
