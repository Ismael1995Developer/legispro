# LegisPro

SaaS jurídico multi-tenant da **LeadForge Digital**.

## Sobre o Projeto

LegisPro é um produto proprietário da LeadForge Digital: uma plataforma SaaS multi-tenant para escritórios de advocacia, com isolamento de dados por tenant (`Tenant`/`TenantUnit`/`TenantMembership`) construído sobre uma base Next.js 15 + TypeScript + Prisma.

O website institucional da Dra. Karine Paulino foi a origem e o piloto técnico do projeto — não é a identidade do produto. Parte do conteúdo abaixo ainda reflete essa origem (site único, não multi-tenant) e será atualizado à medida que a migração avança; ver `docs/legispro/` para o plano mestre e o histórico da separação.

Desenvolvido em Next.js 15 com TypeScript, focado em performance, SEO e experiência do usuário. O site apresenta os serviços jurídicos, blog com artigos, e um painel administrativo completo para gestão de conteúdo.

**Áreas de atuação:**

- Direito do Trabalho — verbas rescisórias, acidentes, assédio moral
- Direito de Família — divórcio, guarda, pensão alimentícia
- Direito Criminal — defesa, habeas corpus, medidas protetivas
- Direito Previdenciário — aposentadoria, auxílio-doença, BPC/LOAS
- Direito Civil — indenizações, cobranças, negativação indevida
- Direito Empresarial — consultoria e assessoria

## Tecnologias

| Camada         | Tecnologia                                     |
| -------------- | ---------------------------------------------- |
| Framework      | Next.js 15.5 (App Router)                      |
| Linguagem      | TypeScript (strict)                            |
| Estilização    | Tailwind CSS                                   |
| Banco de dados | Prisma 6 + PostgreSQL                          |
| Autenticação   | JWT (httpOnly cookies) + bcrypt                |
| Formulários    | React Hook Form + Zod                          |
| Email          | Nodemailer (SMTP)                              |
| Container      | Docker (output standalone)                     |
| CI/CD          | GitHub Actions + Watchtower                    |
| Registry       | Docker Hub (`ismaelcodedev/legispro`, privado) |

## Estrutura do Projeto

```
website-juridico-karine/
├── src/
│   ├── app/
│   │   ├── api/                    # API Routes (REST)
│   │   │   └── painel/             # Endpoints do painel admin
│   │   ├── blog/                   # Listagem e artigos do blog
│   │   ├── painel/                 # Painel administrativo (protegido)
│   │   │   ├── (protected)/        # Rotas autenticadas
│   │   │   │   ├── posts/          # CRUD de artigos
│   │   │   │   └── usuarios/       # CRUD de usuários
│   │   │   └── login/
│   │   └── servicos/               # Páginas de serviços jurídicos
│   ├── components/
│   │   ├── painel/                 # Componentes do painel
│   │   └── structured-data/        # JSON-LD para SEO
│   ├── lib/                        # auth, prisma, api helpers
│   ├── config/                     # env, site config
│   └── styles/                     # globals, fonts
├── prisma/
│   └── schema.prisma               # Models: User, Post
├── public/
│   ├── fonts/                      # Woff2 otimizadas (Nunito, Lato, Lora)
│   └── images/
├── Dockerfile
├── docker-compose.yml
└── .github/workflows/
    └── docker-build.yml            # Build + push para Docker Hub
```

## Scripts

```bash
# Desenvolvimento
npm run dev              # Servidor de desenvolvimento
npm run dev:turbo        # Com Turbopack (mais rápido)

# Produção
npm run build            # Build Next.js standalone
npm run start            # Inicia servidor de produção

# Qualidade
npm run lint             # ESLint
npm run lint:fix         # Corrige automaticamente
npm run format           # Prettier
npm run typecheck        # tsc --noEmit

# SEO
npm run sitemap          # Gera sitemap.xml
```

## Painel Administrativo

Acessível em `/painel/login`. Funcionalidades:

- **Posts**: criar, editar, publicar/rascunho, excluir artigos do blog
- **Usuários**: CRUD completo com perfis ADMIN e AUTHOR
  - Proteções: não é possível remover o último admin ativo, excluir usuário com artigos, desativar a si mesmo
- **Autenticação**: JWT em cookie httpOnly, bcrypt para senhas

As credenciais de acesso são configuradas via variáveis de ambiente na VPS (não ficam no repositório).

## CI/CD — Delivery e deploy (Fase 1.3C)

> A seção abaixo descreve o pipeline atual do LegisPro. Desde 2026-11-13 não existe mais a promoção manual `:stable`: cada publicação envia o SHA e, por padrão, `:latest`, que o Watchtower da VPS aplica sozinho.

**CI / Delivery**: GitHub Actions + Docker Hub privado (`ismaelcodedev/legispro`). Cada build oficial (`.github/workflows/docker-publish.yml`, disparo manual) valida o código, builda e testa a imagem e publica `ismaelcodedev/legispro:<commit SHA completo>`. Com a opção `publicar_latest` marcada (padrão), a mesma imagem testada também é etiquetada e enviada como `:latest`, sem rebuild. **Publicar com latest é fazer deploy.**

**URL pública**: `resolvePublicUrl()` em `src/config/env.ts` alimenta o `metadataBase`, o canonical, os `hreflang`, o sitemap e os links absolutos (e-mail de boas-vindas, OAuth do Google). A ordem é `APP_URL` / `SITE_URL` (lidas em runtime no servidor) e depois `NEXT_PUBLIC_SITE_URL` (gravada no build). Em produção, localhost e `127.0.0.1` são ignorados e o fallback é `https://legispro.leadforgedigital.com.br`. O workflow `docker-publish.yml` (input `public_url`) e o `Dockerfile` (ARG) usam esse mesmo domínio como padrão — até 2026-11-13 o input era `http://127.0.0.1`, e a produção saiu com esse endereço nos links absolutos. Conferir depois do publish: `curl -s https://legispro.leadforgedigital.com.br/painel/login | grep -o 'rel="canonical"[^>]*'` deve mostrar `https://legispro.leadforgedigital.com.br/painel/login`.

**Versionamento**: SHA imutável (nunca sobrescrito) + `:latest`, que aponta para a última publicação feita com `publicar_latest`. Para saber qual commit está em produção: `docker inspect ismaelcodedev/legispro:latest --format '{{index .Config.Labels "org.opencontainers.image.revision"}}'`.

**Migrations**: sempre explícitas, nunca automáticas. Versão **com migration nova**: (1) disparar `docker-publish.yml` com `publicar_latest` desmarcado (sai só o SHA); (2) na VPS, `LEGISPRO_IMAGE_TAG=<SHA>` no `.env` e `docker compose run --rm migrate`; (3) disparar de novo com `publicar_latest` marcado. Pular o passo 1 faz o Watchtower subir o app novo antes do banco migrado.

**CD**: Watchtower controlado por labels (`nickfedor/watchtower`, fork mantido de `containrrr/watchtower`, versão e digest pinados). Esta instância dedicada observa **somente** `legispro_app` (`com.centurylinklabs.watchtower.enable=true` + `com.centurylinklabs.watchtower.scope=legispro`) — nunca o Postgres, nunca `migrate`/`bootstrap_master` (não são serviços de longa duração). `legispro_app` sempre roda `ismaelcodedev/legispro:latest`; `migrate`/`bootstrap_master` sempre usam o SHA explícito escolhido pelo operador. ⚠️ Existe um pré-requisito operacional pendente antes do primeiro deploy real (conflito com o Watchtower global já usado pela Karine na mesma VPS) — ver aviso na seção 3C de [`docs/legispro/DEPLOYMENT_VPS.md`](docs/legispro/DEPLOYMENT_VPS.md).

## Performance e SEO

Otimizações aplicadas:

- **LCP**: `<Image priority>` gera preload correto automaticamente (sem preload manual conflitante)
- **CLS**: título do Hero determinístico (sem `Math.random()` no useEffect)
- **Fontes**: `font-display: swap`, apenas fontes críticas no preload
- **Imagens**: Next.js optimizer entrega `.jpeg` como webp/avif automaticamente
- **Cache**: `max-age=31536000, immutable` para assets estáticos

### Headers de Segurança

| Header                       | Valor                                      |
| ---------------------------- | ------------------------------------------ |
| `X-Frame-Options`            | `SAMEORIGIN`                               |
| `X-Content-Type-Options`     | `nosniff`                                  |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups`                 |
| `Content-Security-Policy`    | Restritivo em produção (sem `unsafe-eval`) |
| `Referrer-Policy`            | `origin-when-cross-origin`                 |

> COOP usa `same-origin-allow-popups` (não `same-origin`) para manter a referência ao popup do Google Calendar para agendamentos.

## Licença

ISC

## Desenvolvedor

**José Ismael Correia**

- Email: ismael1995internacional@gmail.com
- Portfolio: https://ismaelcode.dev.br

## Rodar junto do LeadForge (local)

O `npm run dev` fixa a porta 3000, a mesma do painel LeadForge. Para os dois
ao mesmo tempo, suba o Legispro em outra porta:

```
docker compose -f docker-compose.dev.yml up -d      # Postgres (5435)
npm ci
# .env: DATABASE_URL=postgresql://legispro:legispro_dev_pw@localhost:5435/legispro_dev?schema=public
#       JWT_SECRET=<qualquer texto longo>
npx prisma migrate deploy
npm run db:seed                                      # admin a partir de BLOG_ADMIN_*
npx next dev -p 3002
```

Login: `http://localhost:3002/painel/login`.

Módulos por plano (`essencial`, `processos`, `documentos`, `honorarios`) e a
ponte com o LeadForge: `docs/legispro/MODULOS_POR_PLANO.md`. O que ainda não veio
do sistema da Karine: `docs/legispro/PORT_KARINE_PENDENTE.md`. Testes de
integração: `docker compose -f docker-compose.legispro-paralelo.yml up -d`,
`prisma migrate deploy` nesse banco e `TZ=UTC TEST_DATABASE_URL=<url do paralelo>
npx vitest run --no-file-parallelism`. Primeiro Master da plataforma:
`npm run platform:bootstrap-master` (variáveis `PLATFORM_MASTER_*`).

Referência do antigo `erp-juridico`: `docs/legispro/legacy-reference/`
(`MODULOS-A-PORTAR.md`).
