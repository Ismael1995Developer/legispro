#!/bin/sh
# Trivy LOCAL (docs/reliability/TESTING.md → "Segurança estática").
# - Imagem fixada por DIGEST. v0.76.2 é posterior ao comprometimento de
#   março/2026 (v0.69.4 binário; v0.69.5 e v0.69.6 no Docker Hub — advisory
#   GHSA-69fq-xp46-6x23). O binário da imagem foi conferido contra o tarball
#   da release, cujos checksums têm assinatura Sigstore do workflow oficial.
# - Nada do código é enviado: o Trivy só BAIXA o banco de vulnerabilidades.
# - Saída em docs/reliability/private/scans/ (fora do Git).
# Uso, na raiz do repositório:
#   sh scripts/reliability/scan-trivy.sh            # fs (deps, segredos, config)
#   sh scripts/reliability/scan-trivy.sh <imagem>   # + imagem Docker local
set -eu
IMAGE="aquasec/trivy@sha256:8f6bb947dbc528902e11f2f5be52f7b519f6a39d5d148f41166f2040499768fb" # 0.76.2
OUT="docs/reliability/private/scans"
CACHE="${TRIVY_CACHE_VOLUME:-legispro_trivy_cache}"
mkdir -p "$OUT"
STAMP="$(date +%Y%m%d-%H%M)"

MSYS_NO_PATHCONV=1 docker run --rm \
  -v "$(pwd):/src:ro" -v "$(pwd)/$OUT:/out" -v "$CACHE:/root/.cache/trivy" \
  "$IMAGE" fs /src \
  --scanners vuln,secret,misconfig \
  --skip-dirs /src/node_modules --skip-dirs /src/.next --skip-dirs /src/dist \
  --skip-dirs /src/docs/reliability/private --skip-dirs /src/secrets \
  --format json --output "/out/trivy-fs-$STAMP.json"
echo "Relatório: $OUT/trivy-fs-$STAMP.json"

if [ "${1:-}" != "" ]; then
  MSYS_NO_PATHCONV=1 docker run --rm \
    -v /var/run/docker.sock:/var/run/docker.sock:ro \
    -v "$(pwd)/$OUT:/out" -v "$CACHE:/root/.cache/trivy" \
    "$IMAGE" image "$1" \
    --scanners vuln,secret,misconfig \
    --format json --output "/out/trivy-image-$STAMP.json"
  echo "Relatório: $OUT/trivy-image-$STAMP.json"
fi
