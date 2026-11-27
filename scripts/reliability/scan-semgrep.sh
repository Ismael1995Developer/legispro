#!/bin/sh
# Semgrep CE LOCAL (docs/reliability/TESTING.md → "Segurança estática").
# - Imagem fixada por DIGEST (nunca tag mutável).
# - --metrics=off e sem login: o código NÃO sai da máquina. A rede só é usada
#   para baixar as regras públicas do registry (p/...).
# - Saída em docs/reliability/private/scans/ (fora do Git).
# Uso, na raiz do repositório:  sh scripts/reliability/scan-semgrep.sh
set -eu
IMAGE="semgrep/semgrep@sha256:50b839b576d76426efd3e5cffda2db0d8c403f53aa76e91d42ccf51485ac336c" # 1.153.1
OUT="docs/reliability/private/scans"
mkdir -p "$OUT"
STAMP="$(date +%Y%m%d-%H%M)"

MSYS_NO_PATHCONV=1 docker run --rm \
  -v "$(pwd):/src:ro" -v "$(pwd)/$OUT:/out" -w /src \
  "$IMAGE" semgrep scan \
  --metrics=off --disable-version-check \
  --config /src/.semgrep/legispro.yml \
  --config p/typescript \
  --config p/nodejsscan \
  --config p/jwt \
  --config p/secrets \
  --exclude node_modules --exclude .next --exclude dist \
  --exclude "*.test.ts" --exclude docs \
  --json --output "/out/semgrep-$STAMP.json" \
  src prisma scripts deploy

echo "Relatório: $OUT/semgrep-$STAMP.json"
