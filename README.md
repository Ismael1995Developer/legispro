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

| Camada         | Tecnologia                                           |
| -------------- | ---------------------------------------------------- |
| Framework      | Next.js 15.5 (App Router)                            |
| Linguagem      | TypeScript (strict)                                  |
| Estilização    | Tailwind CSS                                         |
| Banco de dados | Prisma 6 + PostgreSQL                                |
| Autenticação   | JWT (httpOnly cookies) + bcrypt                      |
| Formulários    | React Hook Form + Zod                                |
| Email          | Nodemailer (SMTP)                                    |
| Container      | Docker (output standalone)                           |
| CI/CD          | GitHub Actions + Watchtower                          |
| Registry       | Docker Hub (`ismaelcodedev/legispro`, privado)        |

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

## CI/CD — Deploy na VPS

Fluxo **pull-based** via Watchtower (sem SSH do GitHub para a VPS):

```
git push → GitHub Actions builda a imagem
         → push para Docker Hub (:latest)
         → Watchtower (rodando na VPS) detecta nova imagem a cada 120s
         → faz pull + recria o container automaticamente
```

O container precisa do label `com.centurylinklabs.watchtower.enable=true` no `docker-compose.yml` para ser gerenciado pelo Watchtower.

Para acompanhar o deploy na VPS:

```bash
docker logs watchtower --tail 20
# Linha "Updated=1" confirma que o container foi atualizado
```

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
