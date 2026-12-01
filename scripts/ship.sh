#!/usr/bin/env bash
# scripts/ship.sh — valida tudo (check-all.sh) e, se passar, commita e
# envia pro GitHub. Só pergunta a mensagem de commit se houver algo
# pra commitar; se a árvore já estiver limpa mas com commits locais não
# enviados, só empurra. Nunca usa --amend nem force-push.
set -uo pipefail
cd "$(dirname "$0")/.."

# A checagem de segredos roda no hook .githooks/pre-push. Sem ele ativo,
# nada é commitado nem enviado.
if [ "$(git config --get core.hooksPath)" != ".githooks" ]; then
  echo "Hook de segredos inativo. Rode uma vez: git config core.hooksPath .githooks"
  echo "Nada foi commitado nem enviado."
  exit 1
fi

bash scripts/check-all.sh
CHECK_STATUS=$?
if [ "$CHECK_STATUS" -ne 0 ]; then
  echo
  echo "Corrija os erros acima antes de subir pro GitHub. Nada foi commitado."
  exit "$CHECK_STATUS"
fi

BRANCH="$(git rev-parse --abbrev-ref HEAD)"

if [ -z "$(git status --porcelain)" ]; then
  echo
  echo "Nada para commitar — arvore de trabalho ja limpa."
  AHEAD="$(git rev-list --count "origin/$BRANCH..$BRANCH" 2>/dev/null || echo 0)"
  if [ "$AHEAD" -gt 0 ]; then
    echo "Ha $AHEAD commit(s) local(is) ainda nao enviados. Enviando..."
    git push origin "$BRANCH"
  else
    echo "Nada para enviar."
  fi
  exit 0
fi

echo
echo "Alteracoes a commitar:"
git status --short

# Trava simples contra commitar segredo por engano — nomes comuns de arquivo
# sensivel nunca sao adicionados automaticamente; revisao manual obrigatoria.
SUSPECT="$(git status --porcelain | awk '{print $2}' | grep -Ei '(^|/)\.env($|\.)|\.pem$|\.key$|credentials|secret|\.pfx$|id_rsa' || true)"
if [ -n "$SUSPECT" ]; then
  echo
  echo "Arquivo(s) com nome de possivel segredo — nao commitado automaticamente:"
  echo "$SUSPECT"
  echo "Revise manualmente (git add especifico) e commite na mao."
  exit 1
fi

echo
read -rp "Mensagem do commit: " MSG
if [ -z "$MSG" ]; then
  echo "Mensagem vazia — abortando, nada foi commitado."
  exit 1
fi

git add -A
git commit -m "$MSG"
git push origin "$BRANCH"
