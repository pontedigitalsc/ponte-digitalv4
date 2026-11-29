# Backup e restauração — Ponte Digital (P106-F)

## O que o Supabase oferece (conferido em 29/11/2026, docs oficiais)

| Plano | Backup automático | Observação |
|---|---|---|
| Free | Não incluído | O Supabase recomenda exportar regularmente com `supabase db dump` e guardar fora |
| Pro | Diário, 7 dias | Restaura para o horário do backup (pode perder até 24h) |
| PITR (adicional pago, Pro+) | Contínuo | Contratação depende de aprovação (P106 §21) |

O backup do banco **não inclui arquivos do Storage** (a Ponte não usa Storage hoje).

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
