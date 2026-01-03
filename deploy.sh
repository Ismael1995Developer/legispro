#!/bin/bash
set -e

echo "→ Resolvendo conflitos de arquivos não rastreados"
git stash || true
git clean -fd || true

echo "→ Pull do repositório"
git pull origin main || git pull origin master

echo "→ Parando container antigo"
docker compose down || true

echo "→ Removendo imagens antigas (opcional, para liberar espaço)"
docker image prune -f || true

echo "→ Buildando container com cache"
docker compose build --progress=plain

echo "→ Subindo container"
docker compose up -d

echo "→ Verificando logs"
docker compose logs --tail=50

echo "✅ Deploy concluído!"
