# Dockerfile otimizado para Next.js
FROM node:22-alpine AS base

# Instalar dependências apenas quando necessário
FROM base AS deps
# Verificar https://github.com/nodejs/docker-node para versão do Node
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Copiar arquivos de dependências
COPY package.json package-lock.json* ./

# Configurar npm para melhor performance
RUN npm config set fetch-retries 3 && \
    npm config set fetch-retry-mintimeout 20000 && \
    npm config set fetch-retry-maxtimeout 120000 && \
    npm config set maxsockets 1

# Instalar dependências com cache otimizado
RUN npm ci --prefer-offline --no-audit --maxsockets=1 --loglevel=error || \
    (echo "Primeira tentativa falhou, limpando cache..." && \
     npm cache clean --force && \
     npm ci --prefer-offline --no-audit --maxsockets=1 --loglevel=error)

# Rebuild do código fonte apenas quando necessário
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Desabilitar telemetria do Next.js durante build
ENV NEXT_TELEMETRY_DISABLED=1

# Build args para variáveis NEXT_PUBLIC_* (precisam existir no build do Next).
# Padrão = domínio público de produção, nunca 127.0.0.1/localhost.
ARG NEXT_PUBLIC_SITE_URL=https://legispro.leadforgedigital.com.br
ARG NEXT_PUBLIC_API_URL=https://legispro.leadforgedigital.com.br
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# Site key do Cloudflare Turnstile (pública, mas é de BUILD — o Next a embute no
# bundle do cliente). Padrão vazio: sem chave, o widget não carrega e o site
# segue no fallback. O valor vem só do secret do GitHub (docker-publish.yml);
# nunca coloque uma chave real aqui. A secret do servidor é só de runtime.
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY

# Gerar o Prisma Client (inclui engine musl p/ Alpine via binaryTargets)
RUN npx prisma generate

# Build da aplicação com standalone
RUN npm run build

# Bundle do CLI de bootstrap do Platform Master (Fase 1.3B/DELIVERY-3) — um
# único arquivo CJS em dist/, para o runner não precisar copiar a árvore
# `src/` inteira (nem `scripts/`) só para rodar esse script uma vez. Prisma
# Client/bcryptjs ficam `--external` (resolvidos do node_modules copiado
# abaixo no runner, que já tem os dois).
RUN npm run build:bootstrap
# Feature-047.5: escritório de demonstração dos afiliados (mesmo esquema,
# rodado à mão uma vez — ver scripts/provision-demo-tenant.ts).
RUN npm run build:demo-tenant
# Hotfix PR 1A: backfill do RBAC por vínculo, rodado com `docker exec` no
# container já em execução (simulação por padrão; ver DEPLOYMENT_VPS.md).
RUN npm run build:rbac-backfill

# Imagem de produção, copiar todos os arquivos e executar next
FROM base AS runner
WORKDIR /app

# Rastreabilidade (Fase 1.3C — DELIVERY-2/CD-1): permite descobrir, a partir
# de `docker inspect ismaelcodedev/legispro:latest`, qual commit SHA está
# em produção, sem depender de nenhum registro externo. Nunca um
# segredo — só o SHA (já público em qualquer log do GitHub Actions) e a URL
# do repositório.
ARG GIT_SHA=unknown
LABEL org.opencontainers.image.revision=$GIT_SHA \
      org.opencontainers.image.source="https://github.com/Ismael1995Developer/legispro"

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# curl: mantido (healthchecks e diagnóstico dentro do container)
RUN apk add --no-cache curl

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copiar arquivos necessários
COPY --from=builder /app/public ./public

# Copiar arquivos standalone (server.js + node_modules rastreado)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# --- node_modules completo (Prisma CLI + deps do @prisma/config) ---
# O `output: standalone` do Next só rastreia o que a APP importa, não o
# `prisma migrate deploy` (CLI). As deps do @prisma/config (Prisma 6) —
# c12, deepmerge-ts, effect, empathic e suas transitivas — nunca entram no
# trace, então copiar pacote a pacote virava "whack-a-mole" (effect →
# empathic → c12 → ...). Copiamos o node_modules INTEIRO do builder, que já
# tem todas as deps + o Prisma Client gerado (`prisma generate` rodou lá).
# Sobrescreve o node_modules enxuto do standalone (que é um subconjunto).
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
# Schema, migrations e seed de posts (necessários para migrate deploy + init)
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma

# --- Runtime isolado do LegisPro (Fase 1.3B) ---
# Bundle único do CLI de bootstrap do Platform Master — NUNCA a árvore
# `src/`/`scripts/` inteira, só o artefato já compilado (ver DELIVERY-3).
COPY --from=builder --chown=nextjs:nodejs /app/dist/bootstrap-platform-master.cjs ./dist/bootstrap-platform-master.cjs
COPY --from=builder --chown=nextjs:nodejs /app/dist/provision-demo-tenant.cjs ./dist/provision-demo-tenant.cjs
COPY --from=builder --chown=nextjs:nodejs /app/dist/backfill-rbac-vinculos.cjs ./dist/backfill-rbac-vinculos.cjs
# Entrypoint mínimo (monta DATABASE_URL a partir de secret file, nunca
# migra/semeia/faz bootstrap sozinho — ver o próprio arquivo)
COPY --from=builder --chown=nextjs:nodejs /app/docker-entrypoint-legispro.sh ./docker-entrypoint-legispro.sh
RUN chmod +x ./docker-entrypoint-legispro.sh

# Diretório de uploads (montado como volume em produção)
RUN mkdir -p /app/public/uploads \
    && chown -R nextjs:nodejs /app/public/uploads

# Diretório PRIVADO dos arquivos da importação/exportação em massa (montado
# como volume em produção — ver IMPORT_STORAGE_DIR/karine_import_files no
# docker-compose.yml). Sem isso, o processo roda como usuário não-root
# (nextjs) e não tem permissão para criar essa pasta em runtime, já que
# /app pertence ao root — mesmo motivo do bloco de public/uploads acima.
RUN mkdir -p /app/var/imports \
    && chown -R nextjs:nodejs /app/var/imports

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
# DATABASE_URL (PostgreSQL) é fornecido pelo docker-compose em runtime.

# Feature-031.2: o CMD padrão é o entrypoint do LegisPro (só monta o
# DATABASE_URL e executa o comando). O antigo, da Karine, rodava migrate +
# seed + purge do Cloudflare e criava admin sem escritório. O compose de
# produção sobrescreve `command:` por serviço.
CMD ["./docker-entrypoint-legispro.sh", "node", "server.js"]
