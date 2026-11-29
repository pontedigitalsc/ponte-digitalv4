# Governança de dados — Ponte Digital (P107)

Escopo proporcional à fase de validação. Não é parecer jurídico: a LGPD se aplica (dados pessoais dos empresários e de seus clientes); a revisão jurídica final é decisão da fundadora.

## O que guardamos, para quê, por quanto tempo

| Dado | Finalidade | Minimização | Retenção | Exclusão |
|---|---|---|---|---|
| `interacoes_ia` | Entender recomendações e decisões; Livro de Decisões | Texto exibido + nomes dos campos de contexto usados (nunca valores); sem raciocínio interno | 365 dias (`expiraEm`) | Em cascata com a empresa |
| `contexto_empresa` | Contexto individual com origem | Listas controladas; faturamento só se informado e necessário; null = desconhecido | Enquanto a empresa existir; histórico preservado | Em cascata com a empresa |
| `eventos` | Rastreabilidade técnica e de domínio | Leitura de painel agregada (1/dia), sem snapshot | Sem política ainda (pendência) | Em cascata |
| `dead_letters` | Diagnosticar falhas | Payload resumido sem dados do negócio | Sem política ainda (pendência) | Em cascata |
| `rate_limits` | Limitar abuso | Chave em SHA-256 (sem IP/e-mail em claro) | Janelas vencidas apagadas automaticamente | — |

## Acesso

- Banco: Data API fechada (ADR-038), RLS em todas as tabelas, guard multiempresa no código.
- Inspeção de falhas: `npm run dlq` mostra só IDs, tipos e estados.
- Pendência: exportação dos dados de uma empresa (direito do titular) ainda não existe como função.

## Provedores externos (IA)

Termos do Gemini (conferidos em 29/11/2026, ai.google.dev/terms):
- **Gratuito**: o Google usa o conteúdo enviado e as respostas para melhorar seus produtos, e orienta a não enviar informação sensível, confidencial ou pessoal.
- **Pago** (projeto Cloud com faturamento ativo): prompts e respostas não são usados para melhorar os produtos.

**Regra:** dados de empresas reais só podem ir ao Gemini por conta paga. A chave usada em produção precisa estar num projeto Cloud com faturamento ativo. Isso é decisão e ação da fundadora (há custo).

## Patrimônio coletivo

Desligado. Anonimizar não é só remover o nome: nicho raro + município + porte identificam uma empresa. Nada de benchmarks com poucos Founders.
