# Dockerfile otimizado para Next.js
FROM node:20-alpine AS base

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
ENV NEXT_TELEMETRY_DISABLED 1

# Build args para variáveis NEXT_PUBLIC_* (precisam existir no build do Next)
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# Gerar o Prisma Client (inclui engine musl p/ Alpine via binaryTargets)
RUN npx prisma generate

# Build da aplicação com standalone
RUN npm run build

# Imagem de produção, copiar todos os arquivos e executar next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production
ENV NEXT_TELEMETRY_DISABLED 1

# curl: usado pelo docker-entrypoint.sh para purgar o cache do Cloudflare no boot
RUN apk add --no-cache curl

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copiar arquivos necessários
COPY --from=builder /app/public ./public

# Copiar arquivos standalone (server.js + node_modules rastreado)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# --- Prisma (standalone não rastreia o engine gerado; copiamos explicitamente) ---
# Prisma Client gerado (inclui o query engine musl)
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma ./node_modules/@prisma
# CLI do Prisma — necessário para `prisma migrate deploy` no docker-entrypoint.sh
# (aplica migrations pendentes no banco do volume a cada start).
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/prisma ./node_modules/prisma
# `effect` é dependência de runtime de @prisma/config (Prisma 6) — sem ela o CLI falha
# com "Cannot find module 'effect'" antes mesmo de rodar as migrations.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/effect ./node_modules/effect
# Dependências transitivas do `effect` (carregadas por @prisma/config). Sem elas o
# CLI do Prisma quebra com "Cannot find module 'fast-check'" e o migrate deploy nunca
# roda (causa raiz dos hotfix-migrate-deploy anteriores).
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/fast-check ./node_modules/fast-check
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/pure-rand ./node_modules/pure-rand
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@standard-schema ./node_modules/@standard-schema
# `empathic` é outra dep de runtime do @prisma/config (Prisma 6) — zero-dep, mas
# não rastreada pelo bundle do Next; sem ela o migrate deploy quebra com
# "Cannot find module 'empathic/package'" e as migrations nunca rodam no boot.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/empathic ./node_modules/empathic
# bcryptjs é usado pelo script de init (que roda fora do bundle do Next)
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/bcryptjs ./node_modules/bcryptjs
# Schema, migrations e seed de posts (necessários para migrate deploy + init)
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
# Script de inicialização de dados (admin + posts)
COPY --from=builder --chown=nextjs:nodejs /app/scripts/init-db.js ./scripts/init-db.js
# Entrypoint
COPY --from=builder --chown=nextjs:nodejs /app/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

# Diretório de uploads (montado como volume em produção)
RUN mkdir -p /app/public/uploads \
    && chown -R nextjs:nodejs /app/public/uploads

USER nextjs

EXPOSE 3000

ENV PORT 3000
ENV HOSTNAME "0.0.0.0"
# DATABASE_URL (PostgreSQL) é fornecido pelo docker-compose em runtime.

# migrate deploy + seed + start
CMD ["./docker-entrypoint.sh"]
