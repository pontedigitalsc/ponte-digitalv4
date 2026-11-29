# P106 — O que depende da fundadora (passo a passo)

Nada abaixo foi feito por mim: dependem de acesso que eu não tenho. A ordem importa.
Nenhum passo pede para colar senha ou chave em conversa, commit ou documento.

## 1. Contenção imediata (reversível, sem código) — recomendado já

**Desligar a Data API do Supabase.** A Ponte não usa essa API (verificado no código).
1. supabase.com → projeto da Ponte → **Project Settings** → **Data API** (ou **API**).
2. Desative a exposição da API de dados (*Enable Data API*) e salve. Se houver a opção *Automatically expose new tables*, deixe desligada.
3. Teste: o login e o diagnóstico continuam funcionando (usam Auth e conexão direta).
4. Reverter, se algo quebrar: religar a mesma chave. Nada é apagado.

## 2. Diagnóstico somente leitura (sem alterar nada)

1. Supabase → **SQL Editor** → cole o conteúdo de `sistema/scripts/verificar-rls.sql` → **Run**. Exporte o resultado e me envie (só nomes de tabelas e permissões; não há dados de clientes).
2. No computador, com a `.env` de produção: `cd sistema && node scripts/verificar-role-app.mjs`. Me envie a saída (mostra só nomes de roles).
3. `node scripts/reconciliar-cadastros.mjs 7` — lista divergências entre Auth e banco (só IDs e datas).
4. Vercel → projetos → confira **qual projeto** está publicado em qual domínio e se existe algum deploy deste código (`ponte-digitalv4`). Me diga os nomes.

## 3. Ambiente de staging (pré-requisito para validar o release)

1. Supabase → **New project** (ex.: `ponte-staging`), região igual à de produção. Plano Free basta para testes.
2. Vercel → **Add New → Project** a partir do mesmo repositório, branch `p106/integracao`, nome `ponte-staging`.
3. Variáveis do staging (Vercel → Settings → Environment Variables): as de `sistema/.env.example`, apontando para o projeto **de staging**. `AI_PROVIDER` e `GOOGLE_API_KEY` só se quiser testar o Gemini real.
4. Migrations no staging: no computador, com `DIRECT_URL` do staging: `cd sistema && npx prisma migrate deploy` (se falhar na 002, seguir o procedimento do README). Depois rodar `verificar-rls.sql` no SQL Editor do staging: resultado esperado **EXPOSTO 0**.

## 4. E-mail de confirmação (decisão 4)

No projeto (primeiro staging, depois produção):
1. **Authentication → Sign In / Providers → Email**: *Confirm email* **ligado**.
2. **Authentication → URL Configuration**: *Site URL* = domínio do ambiente (ex.: `https://ponte-staging.vercel.app`); em *Redirect URLs* adicionar `https://<domínio>/auth/confirmar`.
3. **Authentication → Email Templates**:
   - *Confirm signup*: link → `{{ .SiteURL }}/auth/confirmar?token_hash={{ .TokenHash }}&type=email`
   - *Reset password*: link → `{{ .SiteURL }}/auth/confirmar?token_hash={{ .TokenHash }}&type=recovery`
4. **SMTP**: o envio padrão do Supabase tem limite baixo e é só para testes. Para produção, configurar SMTP próprio (**Authentication → SMTP Settings**). Escolher o provedor é decisão sua (pode haver custo).
5. **Rate limits do Auth** (Authentication → Rate Limits): manter os padrões ou reduzir os de e-mail e login. O login acontece direto no Supabase; é esse limite que o protege.
6. Teste no staging: cadastro → e-mail chega → link abre e entra; link usado de novo → aviso de expirado; login antes de confirmar → oferece reenvio; recuperação de senha.

## 5. Founder (decisão 3)

- Opcional: `FOUNDER_VALIDACAO_DIAS` na Vercel (padrão 90).
- Remover `PLANO_INICIAL_NOVAS_CONTAS` da Vercel, se existir (não é mais lida).

## 6. Backup antes de qualquer mudança em produção

Ver `docs/05-OPERATIONS/BACKUP-RESTAURACAO.md`. Confirmar o plano do Supabase (Free não tem backup automático).

## 7. Integração contínua

O repositório tem `.github/workflows/ci.yml`. Ao subir a branch no GitHub, aba **Actions**: o job **CI** deve ficar verde. É a primeira execução real das migrations com o motor do Prisma (bloqueado no meu ambiente).

## 8. O que só acontece com sua aprovação final

Aplicar 013/014/015 em produção, publicar o release, e ligar a confirmação de e-mail em produção — nessa ordem: backup → migrations → deploy → Auth.
