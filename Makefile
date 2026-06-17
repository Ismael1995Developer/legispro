# Makefile — atalhos de desenvolvimento (banco + app).
# Requer Docker Desktop rodando. Uso: make <alvo>  (ex.: make dev)

COMPOSE_DEV = docker compose -f docker-compose.dev.yml

.PHONY: help db-up db-down db-logs db-reset dev migrate migrate-deploy \
        generate studio seed build lint format typecheck verify

help:
	@echo Alvos disponiveis:
	@echo   make dev            - sobe o Postgres e roda o Next dev
	@echo   make db-up          - sobe o Postgres de dev
	@echo   make db-down        - para o Postgres de dev
	@echo   make db-logs        - logs do Postgres
	@echo   make migrate        - cria/aplica migration de dev
	@echo   make migrate-deploy - aplica migrations pendentes
	@echo   make generate       - prisma generate
	@echo   make seed           - popula admin + posts
	@echo   make studio         - abre o Prisma Studio
	@echo   make db-reset       - RESETA o banco de dev, apaga TUDO
	@echo   make verify         - lint + typecheck + build

db-up:
	$(COMPOSE_DEV) up -d

db-down:
	$(COMPOSE_DEV) down

db-logs:
	$(COMPOSE_DEV) logs -f postgres

dev: db-up
	npm run dev

migrate:
	npx prisma migrate dev

migrate-deploy:
	npx prisma migrate deploy

generate:
	npx prisma generate

seed:
	node scripts/init-db.js

studio:
	npx prisma studio

db-reset:
	npx prisma migrate reset

build:
	npm run build

lint:
	npm run lint

format:
	npm run format

typecheck:
	npm run typecheck

verify: lint typecheck build
	@echo OK
