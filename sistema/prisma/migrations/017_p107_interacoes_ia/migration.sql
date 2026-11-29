-- P107-C — respostas da IA preservadas com estado, proveniência e retenção.
-- Uma linha por geração. Não guarda raciocínio interno do modelo nem segredos.
CREATE TABLE "interacoes_ia" (
    "id" TEXT NOT NULL,
    "empresaId" TEXT NOT NULL,
    "usuarioId" TEXT,
    "operacaoId" TEXT NOT NULL,
    "sessaoId" TEXT,
    "mensagemUsuario" TEXT NOT NULL,
    "resposta" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'INICIADA',
    "provedor" TEXT NOT NULL,
    "modelo" TEXT,
    "versaoPrompt" TEXT NOT NULL,
    "referencias" JSONB,
    "latenciaMs" INTEGER,
    "primeiroTrechoMs" INTEGER,
    "tokensEntrada" INTEGER,
    "tokensSaida" INTEGER,
    "avaliacao" TEXT NOT NULL DEFAULT 'NAO_AVALIADA',
    "acaoCognitivaId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "concluidoEm" TIMESTAMP(3),
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "interacoes_ia_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "interacoes_ia_empresaId_operacaoId_key" ON "interacoes_ia"("empresaId", "operacaoId");
CREATE INDEX "interacoes_ia_empresaId_criadoEm_idx" ON "interacoes_ia"("empresaId", "criadoEm");
CREATE INDEX "interacoes_ia_estado_criadoEm_idx" ON "interacoes_ia"("estado", "criadoEm");
CREATE INDEX "interacoes_ia_expiraEm_idx" ON "interacoes_ia"("expiraEm");
ALTER TABLE "interacoes_ia" ADD CONSTRAINT "interacoes_ia_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "interacoes_ia" ADD CONSTRAINT "interacoes_ia_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "interacoes_ia" ADD CONSTRAINT "interacoes_ia_acaoCognitivaId_fkey" FOREIGN KEY ("acaoCognitivaId") REFERENCES "acoes_cognitivas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "interacoes_ia" ENABLE ROW LEVEL SECURITY;
