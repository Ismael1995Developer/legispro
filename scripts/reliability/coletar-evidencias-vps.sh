#!/bin/sh
# Coleta de evidências na VPS — OPS-004 (backup) e SEC-004 (IP de origem).
# docs/reliability/RUNBOOK.md → "Evidências da VPS".
#
# SOMENTE LEITURA: lista, lê configuração e conta. Não cria, não altera, não
# reinicia nada. Não imprime segredos: linhas com senha/token/chave são
# omitidas, e o .env e /run/secrets nunca são lidos.
#
# Uso (na VPS, como o usuário que opera o Docker):
#   sh coletar-evidencias-vps.sh > evidencias-$(date +%Y%m%d).txt 2>&1
# Revise o arquivo antes de compartilhar.

set -u
redact() { grep -viE 'pass|secret|token|key|senha|authorization' || true; }
section() { printf '\n===== %s =====\n' "$1"; }

section "Data / host"
date -u
uname -sr
nproc 2>/dev/null
free -m 2>/dev/null

section "OPS-004 — containers (nomes, imagens, estado)"
docker ps -a --format '{{.Names}}\t{{.Image}}\t{{.Status}}' 2>/dev/null

section "OPS-004 — agendamentos (cron do usuário, /etc/cron.*, timers)"
crontab -l 2>/dev/null | redact || echo "(sem crontab do usuário)"
ls -la /etc/cron.d /etc/cron.daily /etc/cron.weekly 2>/dev/null
grep -rilE 'pg_dump|pg_dumpall|backup|restic|borg|rclone' /etc/cron.d /etc/cron.daily \
  /etc/cron.weekly /etc/crontab 2>/dev/null || echo "(nenhum cron com pg_dump/backup)"
systemctl list-timers --all 2>/dev/null | grep -iE 'backup|dump|pg|restic|borg' \
  || echo "(nenhum timer de backup)"

section "OPS-004 — arquivos de dump recentes (últimos 30 dias)"
for d in /srv /opt /root /home /var/backups /backup /backups; do
  [ -d "$d" ] || continue
  find "$d" -xdev -type f \( -iname '*.dump' -o -iname '*.sql' -o -iname '*.sql.gz' \
    -o -iname '*.backup' -o -iname '*.gpg' \) -mtime -30 2>/dev/null \
    -exec ls -la {} \; 2>/dev/null | head -50
done
echo "(fim da busca)"

section "OPS-004 — volume do Postgres do LegisPro"
docker volume ls --format '{{.Name}}' 2>/dev/null | grep -i legispro
docker volume inspect legispro_legispro_pg_data --format '{{.Mountpoint}}' 2>/dev/null \
  || docker volume inspect legispro_pg_data --format '{{.Mountpoint}}' 2>/dev/null
docker exec legispro_postgres psql -U legispro -d legispro -Atc \
  "select pg_size_pretty(pg_database_size(current_database()));" 2>/dev/null \
  || echo "(não foi possível ler o tamanho do banco)"

section "SEC-004 — proxy (Nginx Proxy Manager): cabeçalhos de IP"
NPM=$(docker ps --format '{{.Names}}\t{{.Image}}' 2>/dev/null \
  | grep -iE 'nginx-proxy-manager|jc21|npm' | head -1 | cut -f1)
if [ -n "$NPM" ]; then
  echo "container: $NPM"
  docker exec "$NPM" sh -c '
    grep -rnE "X-Forwarded-For|X-Real-IP|real_ip_header|set_real_ip_from|proxy_add_x_forwarded_for|remote_addr" \
      /etc/nginx/conf.d/include/ /etc/nginx/nginx.conf 2>/dev/null | head -40
    echo "--- proxy hosts que apontam para o legispro:"
    grep -lE "legispro" /data/nginx/proxy_host/*.conf 2>/dev/null
    for f in $(grep -lE "legispro" /data/nginx/proxy_host/*.conf 2>/dev/null); do
      echo "## $f"
      grep -nE "X-Forwarded-For|X-Real-IP|real_ip|include|proxy_pass|server_name" "$f"
    done
  ' 2>/dev/null | redact
else
  echo "(container do NPM não encontrado pelo nome)"
fi

section "SEC-004 — há Cloudflare na frente? (cabeçalhos da resposta pública)"
echo "Rode da SUA máquina, não da VPS:  curl -sI https://<dominio-do-legispro>/ | grep -iE 'server|cf-ray'"

section "Fim"
