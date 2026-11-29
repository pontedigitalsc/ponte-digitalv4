-- P107-B — idempotência e semântica dos eventos; estados de recuperação das dead letters.
-- Só colunas novas e índice parcial: registros existentes ficam com chave NULL (não conflitam).
ALTER TABLE "eventos" ADD COLUMN "idempotencyKey" TEXT;
ALTER TABLE "eventos" ADD COLUMN "categoria" TEXT;
-- Unicidade garantida pelo banco (resiste a concorrência), por empresa.
CREATE UNIQUE INDEX "eventos_tenantId_idempotencyKey_key"
  ON "eventos"("tenantId", "idempotencyKey") WHERE "idempotencyKey" IS NOT NULL;

ALTER TABLE "dead_letters" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'PENDENTE';
ALTER TABLE "dead_letters" ADD COLUMN "classeFalha" TEXT;
ALTER TABLE "dead_letters" ADD COLUMN "proximaTentativaEm" TIMESTAMP(3);
ALTER TABLE "dead_letters" ADD COLUMN "resolvidoEm" TIMESTAMP(3);
ALTER TABLE "dead_letters" ADD COLUMN "ultimoErro" TEXT;
CREATE INDEX "dead_letters_status_proximaTentativaEm_idx" ON "dead_letters"("status", "proximaTentativaEm");

-- Trava atômica do processamento cognitivo do diagnóstico (uma vez por conversa).
ALTER TABLE "conversas" ADD COLUMN "processadaEm" TIMESTAMP(3);

-- Evento entregue a NENHUM handler não é "processado" (PG ≥ 12: permitido aqui; o valor não é usado nesta migration).
ALTER TYPE "EventStatus" ADD VALUE IF NOT EXISTS 'SEM_HANDLER';
