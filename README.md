# Website Jurídico - Dra. Karine Paulino

Site institucional da advogada Dra. Karine Paulino, especializada em Direito do Trabalho, Família e Criminal.

## 📋 Sobre o Projeto

Website desenvolvido em Next.js 15 com TypeScript, focado em performance, SEO e experiência do usuário. O site apresenta os serviços jurídicos oferecidos pela Dra. Karine Paulino, incluindo:

- **Direito do Trabalho**: Verbas rescisórias, acidentes de trabalho, assédio moral, entre outros
- **Direito de Família**: Divórcio, guarda de filhos, pensão alimentícia, regulamentação de visitas
- **Direito Criminal**: Defesa criminal, habeas corpus, medidas protetivas
- **Direito Previdenciário**: Aposentadorias, auxílio-doença, BPC/LOAS
- **Direito Civil**: Indenizações, cobrança de dívidas, negativação indevida
- **Direito Empresarial**: Consultoria e assessoria empresarial

## 🚀 Tecnologias

- **Framework**: Next.js 15.5.3
- **Linguagem**: TypeScript
- **Estilização**: Tailwind CSS
- **Formulários**: React Hook Form + Zod
- **Email**: Nodemailer (SMTP)
- **Deploy**: Docker + GitHub Actions
- **Container Registry**: Docker Hub (`ismaelcodedev/website-juridico-karine`)

## 📦 Estrutura do Projeto

```
website-juridico-karine/
├── src/
│   ├── app/              # App Router do Next.js
│   │   ├── api/          # API Routes
│   │   ├── blog/         # Blog MDX
│   │   └── ...
│   ├── components/       # Componentes React
│   ├── lib/              # Utilitários e helpers
│   ├── types/            # TypeScript types
│   └── styles/           # Estilos globais
├── public/               # Arquivos estáticos
├── Dockerfile            # Build da imagem Docker
├── docker-compose.yml    # Configuração Docker Compose
└── .github/workflows/    # GitHub Actions
```

## 🛠️ Scripts Disponíveis

```bash
# Desenvolvimento
npm run dev              # Inicia servidor de desenvolvimento
npm run dev:turbo        # Inicia com Turbopack

# Build
npm run build            # Build de produção
npm run start            # Inicia servidor de produção

# Qualidade de Código
npm run lint             # Executa ESLint
npm run lint:fix         # Corrige problemas do ESLint
npm run format           # Formata código com Prettier

# SEO
npm run sitemap          # Gera sitemap.xml
```

## 🐳 Docker

### Build Local

```bash
docker build -t website-juridico-karine:latest .
docker run -p 3000:3000 website-juridico-karine:latest
```

### Docker Compose

```bash
docker compose up -d
```

## 🔄 CI/CD

O projeto utiliza GitHub Actions para build e deploy automatizado:

1. **Build**: A imagem Docker é construída no GitHub Actions
2. **Push**: A imagem é enviada para Docker Hub (`ismaelcodedev/website-juridico-karine`)
3. **Deploy**: A VPS faz apenas `docker pull` e `docker compose up`

## 🔒 Segurança

- Variáveis de ambiente não são commitadas
- Chaves SSH e tokens são armazenados como secrets do GitHub
- LGPD: Formulários incluem consentimento para tratamento de dados

## 📄 Licença

ISC

## 👨‍💻 Desenvolvedor

**José Ismael Correia**
- Email: ismael1995internacional@gmail.com
- Portfolio: https://ismaelcode.dev.br

