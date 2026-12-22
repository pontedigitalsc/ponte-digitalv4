-- P108 — Livro de Decisões (ADR-039, aprovado): decisão humana separada da execução;
-- resultado ligado à ação. Só colunas opcionais: nada é alterado nos dados existentes.
ALTER TABLE "acoes_cognitivas" ADD COLUMN "decisao" TEXT;            -- null = recomendada, ainda sem decisão
ALTER TABLE "acoes_cognitivas" ADD COLUMN "decididaEm" TIMESTAMP(3);
ALTER TABLE "acoes_cognitivas" ADD COLUMN "decididaPorId" TEXT;
ALTER TABLE "acoes_cognitivas" ADD COLUMN "motivoDecisao" TEXT;
ALTER TABLE "acoes_cognitivas" ADD CONSTRAINT "acoes_cognitivas_decididaPorId_fkey" FOREIGN KEY ("decididaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "outcomes" ADD COLUMN "acaoCognitivaId" TEXT;
ALTER TABLE "outcomes" ADD COLUMN "atribuicao" TEXT NOT NULL DEFAULT 'SUGERIDA'; -- SUGERIDA | CONFIRMADA
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_acaoCognitivaId_fkey" FOREIGN KEY ("acaoCognitivaId") REFERENCES "acoes_cognitivas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "outcomes_acaoCognitivaId_idx" ON "outcomes"("acaoCognitivaId");
