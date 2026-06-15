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

echo "[entrypoint] Iniciando servidor Next.js..."
exec node server.js
