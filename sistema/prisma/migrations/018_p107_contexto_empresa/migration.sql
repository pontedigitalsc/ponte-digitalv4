-- P107-D — contexto empresarial estruturado com proveniência (um atributo por linha).
-- Histórico preservado: a linha anterior vira SUBSTITUIDO; contradições ficam CONTESTADO.
CREATE TABLE "contexto_empresa" (
    "id" TEXT NOT NULL,
    "empresaId" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "valor" TEXT,
    "origem" TEXT NOT NULL,
    "situacao" TEXT NOT NULL DEFAULT 'ATUAL',
    "fonteTipo" TEXT NOT NULL,
    "fonteId" TEXT,
    "confianca" DOUBLE PRECISION,
    "confirmadoEm" TIMESTAMP(3),
    "registradoPorId" TEXT,
    "registradoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "substituidoEm" TIMESTAMP(3),
    CONSTRAINT "contexto_empresa_pkey" PRIMARY KEY ("id")
);
-- No máximo um valor ATUAL por chave e empresa (garantido pelo banco).
CREATE UNIQUE INDEX "contexto_empresa_atual_key" ON "contexto_empresa"("empresaId", "chave") WHERE "situacao" = 'ATUAL';
CREATE INDEX "contexto_empresa_empresaId_chave_idx" ON "contexto_empresa"("empresaId", "chave");
ALTER TABLE "contexto_empresa" ADD CONSTRAINT "contexto_empresa_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "contexto_empresa" ENABLE ROW LEVEL SECURITY;
