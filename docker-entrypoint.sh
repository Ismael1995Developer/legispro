#!/bin/sh
set -e

DB_FILE="/app/data/blog.db"
DB_TEMPLATE="/app/prisma/blog.empty.db"

# Primeira execução no volume vazio: copia o banco-template já migrado.
if [ ! -f "$DB_FILE" ]; then
  echo "[entrypoint] Banco não encontrado — criando a partir do template migrado..."
  cp "$DB_TEMPLATE" "$DB_FILE"
fi

echo "[entrypoint] Inicializando dados (admin + posts)..."
node scripts/init-db.js || true

echo "[entrypoint] Iniciando servidor Next.js..."
exec node server.js
