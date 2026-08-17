#!/usr/bin/env bash
# scripts/check-all.sh — roda toda a validação (Prettier, TypeScript, ESLint,
# testes, build) numa passada só. Continua mesmo se um passo falhar, pra
# reportar TODOS os problemas de uma vez (não só o primeiro). Se algo falhar,
# grava o log de cada passo que falhou em validacao-erros.log (já no
# .gitignore via *.log) e sai com código != 0. Se tudo passar, apaga o log
# antigo (se sobrou de uma execução anterior) e sai 0.
#
# Usado por `make check` e, antes de commitar, por `make ship`.
set -uo pipefail
cd "$(dirname "$0")/.."

REPORT="validacao-erros.log"
rm -f "$REPORT"
FAILED=0

run_step() {
  name="$1"
  shift
  echo "==> $name"
  if output="$("$@" 2>&1)"; then
    echo "    OK"
  else
    FAILED=1
    echo "    FALHOU (detalhes em $REPORT)"
    {
      echo "## $name"
      echo
      echo '```'
      echo "$output"
      echo '```'
      echo
    } >>"$REPORT"
  fi
}

run_step "Formatacao (Prettier)" npm run format:check
run_step "Tipos (TypeScript)" npm run typecheck
run_step "Lint (ESLint)" npm run lint
run_step "Testes (Vitest)" npm run test
run_step "Build (Next.js)" npm run build

# `next-sitemap` (postbuild) reescreve public/sitemap.xml com timestamps
# novos a cada build — não é uma mudança real, não deve virar diff/commit.
git checkout -- public/sitemap.xml 2>/dev/null || true

if [ "$FAILED" -eq 1 ]; then
  echo
  echo "Validacao falhou. Erros completos em: $REPORT"
  exit 1
fi

echo
echo "Tudo passou: formatacao, tipos, lint, testes e build."
rm -f "$REPORT"
exit 0
