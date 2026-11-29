#!/usr/bin/env bash
# P107-A — migrations em banco VAZIO de CI pelo mecanismo oficial do Prisma.
# A 002 só é marcada como aplicada com evidência de que:
#   1. a migration que falhou é EXATAMENTE a 002_p36_materialization;
#   2. o erro é na 1ª instrução dela (type "ImpactoHipotese" already exists) — logo
#      nenhuma instrução da 002 foi aplicada (sem aplicação parcial);
#   3. depois de tudo aplicado, o banco é idêntico ao schema.prisma (migrate diff).
# Qualquer outra falha interrompe o pipeline.
set -uo pipefail
LOG=$(mktemp)

npx prisma migrate deploy 2>&1 | tee "$LOG"
STATUS=${PIPESTATUS[0]}
if [ "$STATUS" -ne 0 ]; then
  if grep -q "Migration name: 002_p36_materialization" "$LOG" && grep -q 'type "ImpactoHipotese" already exists' "$LOG"; then
    echo "::notice::Evidência: falha na 1ª instrução da 002 (objetos já criados pela 001). Marcando a 002 como aplicada."
    npx prisma migrate resolve --applied 002_p36_materialization || exit 1
    npx prisma migrate deploy || { echo "::error::Falha após resolver a 002 — pipeline interrompido."; exit 1; }
  else
    echo "::error::Falha de migration que NÃO é a falha conhecida da 002 — pipeline interrompido."
    exit 1
  fi
fi

npx prisma migrate status || exit 1
# Equivalência: o banco migrado precisa ser idêntico ao schema.prisma
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code \
  || { echo "::error::Banco migrado difere do schema.prisma."; exit 1; }
echo "Migrations validadas."
