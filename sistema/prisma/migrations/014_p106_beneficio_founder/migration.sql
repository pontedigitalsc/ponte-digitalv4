-- P106 (decisão 3) — benefício de plano temporário para Founders em validação.
-- Só colunas novas, todas opcionais: não altera dados existentes.
-- O plano contratado continua em "plano"; o benefício vale enquanto beneficioAte > agora.
ALTER TABLE "empresas" ADD COLUMN "beneficioPlano" "Plano";
ALTER TABLE "empresas" ADD COLUMN "beneficioAte" TIMESTAMP(3);
ALTER TABLE "empresas" ADD COLUMN "beneficioOrigem" TEXT;
