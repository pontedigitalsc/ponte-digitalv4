-- P106-D — limite de requisições compartilhado entre instâncias (Vercel).
-- Janela fixa por chave. A chave é um hash SHA-256 (não guarda IP nem e-mail em claro).
CREATE TABLE "rate_limits" (
    "chave" TEXT NOT NULL,
    "janela" BIGINT NOT NULL,
    "contagem" INTEGER NOT NULL DEFAULT 1,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("chave", "janela")
);
CREATE INDEX "rate_limits_expiraEm_idx" ON "rate_limits"("expiraEm");
-- Data API fechada (ADR-038): toda tabela nova nasce com RLS.
ALTER TABLE "rate_limits" ENABLE ROW LEVEL SECURITY;
