# GITHUB WORKFLOW — CI/CD do LegisPro

> Fase 1.2R. Define o que roda automaticamente neste repositório e, principalmente, o que **não** roda ainda — deploy real do LegisPro é uma decisão de produto futura, não um acidente de CI.

## Regra desta fase

**CI: sim. CD: não.**

O repositório `legispro` deve ter um workflow de CI (`.github/workflows/ci.yml`) rodando em todo push/PR: install, `prisma validate`, TypeScript, ESLint, Prettier, testes, build. Isso garante que o código permaneça saudável enquanto o produto avança, sem custo de risco (CI só builda/testa, nunca publica imagem nem toca em infraestrutura).

**Não existe (e não deve existir ainda) nenhum workflow de CD/deploy neste repositório.** Deploy do LegisPro como produto próprio só volta a ser cogitado depois que existirem: multi-tenancy completo e testado, migration validada e aplicada de forma segura, Entitlements, billing, um tenant piloto real e um plano de rollback — nenhum desses pré-requisitos está pronto hoje.

## Por que essa cautela — o que já aconteceu

Durante a consolidação desta fase (ver `docs/legispro/KARINE_SEPARATION_STATUS.md` no repositório da Karine), foi descoberto que `website-jur-dico-karine` tinha um workflow de deploy (`deploy.yml`, `workflow_dispatch` manual) que builda a imagem Docker de produção e a publica no Docker Hub, redeployada automaticamente pelo Watchtower da VPS via `prisma migrate deploy` **incondicional** no entrypoint do container. Como o `main` daquele repositório já continha a migration multi-tenant (`20260908072547_legispro_tenant_foundation`), um clique manual nesse workflow aplicaria a migration direto na produção real da Karine — sem confirmação adicional. O workflow foi desabilitado (`gh workflow disable`, reversível) como mitigação imediata.

A lição para este repositório novo: **nenhum workflow de deploy deve existir até que exista, de fato, um destino de deploy seguro e autorizado para o LegisPro** — evita reproduzir o mesmo risco desde o primeiro dia.

## Estrutura esperada de `.github/workflows/ci.yml`

```yaml
on:
  push:
    branches: ["**"]
  pull_request:

jobs:
  ci:
    steps:
      - checkout
      - setup Node
      - npm ci
      - prisma validate
      - typecheck (tsc --noEmit)
      - eslint
      - prettier --check
      - npm test (vitest)
      - npm run build
```

Sem step de Docker, sem `docker/login-action`, sem `secrets.DOCKERHUB_*`, sem qualquer menção a Watchtower/VPS.

## Quando CD for autorizado (futuro, fora desta fase)

Quando o produto estiver pronto para ganhar deploy próprio, seguir o MESMO padrão pull-based documentado em `Skills/Projetos/DEPLOY-CICD.md` (Watchtower, sem SSH de entrada) — mas com pelo menos:

- Um `environment` do GitHub com aprovação manual antes do job de build/push (ou, na ausência de GitHub Pro/Team para essa feature em repositório privado, um input explícito de confirmação no `workflow_dispatch`, seguindo o mesmo padrão de proteção aplicado retroativamente em `website-jur-dico-karine`).
- Validação de que a migration a ser aplicada foi revisada e autorizada explicitamente antes do deploy — nunca `prisma migrate deploy` cego contra produção.
- Plano de rollback documentado antes do primeiro deploy real.

## Branch protection

Branch protection rules (required reviews, required status checks) exigem GitHub Pro/Team em repositórios privados — não disponível no plano atual (confirmado via `gh api repos/.../branches/main/protection` → 403 "Upgrade to GitHub Pro"). Até que isso mude, a proteção de `main` é por convenção/disciplina de processo (ver `BRANCHING_STRATEGY.md`), não por enforcement automático do GitHub.
