#!/usr/bin/env bash
# P107-A — o passivo de lint é eliminado aos poucos, mas nenhum erro NOVO entra.
# Compara a contagem de erros por (arquivo, regra) com scripts/ci/lint-baseline.txt.
# Para atualizar a linha de base DEPOIS de corrigir erros: bash scripts/ci/lint-sem-erros-novos.sh --atualizar
set -uo pipefail
BASE=scripts/ci/lint-baseline.txt
ATUAL=$(mktemp)
npx eslint src -f json 2>/dev/null | node -e '
  let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{
    const r=JSON.parse(d), m={};
    for (const f of r) for (const x of f.messages) if (x.severity===2) {
      const k=f.filePath.replace(process.cwd()+"/","")+" "+(x.ruleId||"parse"); m[k]=(m[k]||0)+1 }
    console.log(Object.keys(m).sort().map(k=>m[k]+" "+k).join("\n"))
  })' > "$ATUAL"
if [ "${1:-}" = "--atualizar" ]; then cp "$ATUAL" "$BASE"; echo "Linha de base: $(awk '{s+=$1} END {print s}' "$BASE") erros."; exit 0; fi
NOVOS=$(awk 'NR==FNR {b[$2" "$3]=$1; next} { k=$2" "$3; if (!(k in b) || $1>b[k]) print "  +" ($1-(k in b?b[k]:0)) " " k }' "$BASE" "$ATUAL")
echo "Erros de lint: $(awk '{s+=$1} END {print s+0}' "$ATUAL") (linha de base: $(awk '{s+=$1} END {print s+0}' "$BASE"))"
if [ -n "$NOVOS" ]; then echo "::error::Erros de lint NOVOS:"; echo "$NOVOS"; exit 1; fi
echo "Nenhum erro novo."
