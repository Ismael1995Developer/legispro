#!/bin/sh
# Entrypoint MÍNIMO do runtime isolado do LegisPro (Fase 1.3B) — usado pelos
# 3 serviços do compose (legispro_app/migrate/bootstrap_master), todos com
# a MESMA imagem versionada. Faz SOMENTE:
#
#   1. monta DATABASE_URL a partir de LEGISPRO_DB_PASSWORD_FILE (arquivo
#      protegido — ver LEGISPRO_SECRETS_DIR no compose), sem nunca
#      logar/ecoar a senha;
#   2. exec do comando recebido (`"$@"`).
#
# NUNCA roda migration, seed, bootstrap do Master ou purge de Cloudflare —
# isso é decidido pelo `command:` de cada serviço no
# deploy/legispro/docker-compose.yml, nunca aqui. Diferente de
# docker-entrypoint.sh (raiz do repo, herança do fluxo da Karine — não usado
# por este compose, nunca alterado por esta fase).
set -e

if [ -n "$LEGISPRO_DB_PASSWORD_FILE" ]; then
  if [ ! -r "$LEGISPRO_DB_PASSWORD_FILE" ]; then
    echo "[entrypoint-legispro] LEGISPRO_DB_PASSWORD_FILE definido mas ilegível: $LEGISPRO_DB_PASSWORD_FILE" >&2
    exit 1
  fi
  _legispro_db_password="$(cat "$LEGISPRO_DB_PASSWORD_FILE")"
  # Pool do processo do app. 25 consultas ao mesmo tempo cobrem cerca de
  # 100 pessoas no painel (a maioria espera entre um clique e outro). O
  # Postgres deste compose aceita 80. pool_timeout espera na fila em vez de
  # falhar no primeiro pico.
  export DATABASE_URL="postgresql://${LEGISPRO_DB_USER:-legispro}:${_legispro_db_password}@${LEGISPRO_DB_HOST:-legispro_postgres}:5432/${LEGISPRO_DB_NAME:-legispro}?schema=public&connection_limit=${LEGISPRO_DB_CONNECTION_LIMIT:-25}&pool_timeout=20"
  unset _legispro_db_password
elif [ -z "$DATABASE_URL" ]; then
  echo "[entrypoint-legispro] Defina LEGISPRO_DB_PASSWORD_FILE (preferível) ou DATABASE_URL diretamente." >&2
  exit 1
fi

exec "$@"
