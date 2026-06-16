#!/bin/sh
set -e

DB_FILE="/app/data/blog.db"
DB_TEMPLATE="/app/prisma/blog.empty.db"

# Primeira execução no volume vazio: copia o banco-template já migrado.
if [ ! -f "$DB_FILE" ]; then
  echo "[entrypoint] Banco não encontrado — criando a partir do template migrado..."
  cp "$DB_TEMPLATE" "$DB_FILE"
fi

# Aplica migrations pendentes no banco do volume (idempotente).
# Essencial para bancos que JÁ existiam antes de novas migrations — sem isso,
# colunas/tabelas novas (ex.: Booking, User.bookable) ficam ausentes em produção.
# Não-fatal: se falhar, o site sobe mesmo assim (logamos o aviso para diagnóstico).
echo "[entrypoint] Aplicando migrations pendentes (prisma migrate deploy)..."
node node_modules/prisma/build/index.js migrate deploy \
  || echo "[entrypoint] ⚠️ migrate deploy falhou — verifique o schema do banco nos logs."

echo "[entrypoint] Inicializando dados (admin + posts)..."
node scripts/init-db.js || true

# Purga o cache do Cloudflare assim que o servidor novo estiver no ar.
# Roda em segundo plano: espera o Next responder localmente e então zera o
# cache da borda — garante que cada deploy fique visível imediatamente, sem
# servir HTML/imagens da versão anterior. Desativado se as chaves não existirem.
if [ -n "$CF_ZONE_ID" ] && [ -n "$CF_API_TOKEN" ]; then
  (
    for i in $(seq 1 30); do
      if wget -qO- http://127.0.0.1:3000 >/dev/null 2>&1; then break; fi
      sleep 2
    done
    echo "[entrypoint] Purgando cache do Cloudflare..."
    if curl -fsS -X POST \
      "https://api.cloudflare.com/client/v4/zones/$CF_ZONE_ID/purge_cache" \
      -H "Authorization: Bearer $CF_API_TOKEN" \
      -H "Content-Type: application/json" \
      --data '{"purge_everything":true}' >/dev/null; then
      echo "[entrypoint] ✅ Cache do Cloudflare limpo."
    else
      echo "[entrypoint] ⚠️ Falha ao limpar cache do Cloudflare."
    fi
  ) &
else
  echo "[entrypoint] CF_ZONE_ID/CF_API_TOKEN ausentes — purge do Cloudflare desativado."
fi

echo "[entrypoint] Iniciando servidor Next.js..."
exec node server.js
