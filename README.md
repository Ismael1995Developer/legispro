# LegisPro

LegisPro é a plataforma SaaS da **LeadForge Digital** para advogados e escritórios de advocacia. Reúne a gestão de processos, prazos e atividades do escritório em um painel com dados separados por organização.

[Conheça o LegisPro](https://legispro.leadforgedigital.com.br/)

## Funcionalidades

- Gestão e monitoramento de processos, com acompanhamento de atualizações.
- Agenda, lembretes e organização de prazos e atendimentos.
- Cadastro de clientes, CRM, documentos e contratos.
- Gestão financeira, acordos e honorários.
- Administração de unidades, usuários e permissões por organização.

## Estrutura e tecnologias

| Diretório         | Responsabilidade                                                          |
| ----------------- | ------------------------------------------------------------------------- |
| `src/app/`        | Site do produto, painel autenticado e rotas da API no Next.js App Router. |
| `src/components/` | Componentes de interface compartilhados.                                  |
| `src/lib/`        | Regras de negócio, autenticação e integrações.                            |
| `prisma/`         | Esquema do PostgreSQL, migrações e dados iniciais.                        |
| `e2e/`            | Testes de ponta a ponta.                                                  |

A aplicação usa Next.js 15, React, TypeScript, Tailwind CSS, Prisma 6 e PostgreSQL. [Arquitetura do LegisPro](docs/legispro/ARQUITETURA_LEGISPRO.md)

## Desenvolvimento local

Use Node.js 22, npm e Docker com Compose. Em um ambiente novo, copie `.env.example` para `.env`. Configure `DATABASE_URL` para o PostgreSQL de desenvolvimento, que o Compose expõe na porta `5435`, e defina um `JWT_SECRET` local. Use `APP_URL=http://127.0.0.1:3200` para os links gerados no ambiente local.

Com um banco de desenvolvimento dedicado, execute na raiz do repositório:

```bash
npm ci
docker compose -f docker-compose.dev.yml up -d --wait postgres
npm run db:generate
npx prisma migrate deploy
npm run dev
```

A porta padrão do servidor é `3200`. [Painel local](http://127.0.0.1:3200/painel/login)

Para popular um banco local com os dados iniciais, configure as variáveis `BLOG_ADMIN_*` do modelo e execute `npm run db:seed`.

## Verificações

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Os testes de integração usam um banco local dedicado, com nome terminado em `_test` ou `_ci`, apontado por `TEST_DATABASE_URL`. [Workflow de CI](.github/workflows/ci.yml)

## Configuração

Mantenha `package.json`, `package-lock.json` e os modelos de configuração versionados. Guarde arquivos `.env` reais, credenciais, backups, documentos de clientes e uploads em armazenamento privado.

## Licença

Licença proprietária da LeadForge Digital. O uso comercial ou não comercial, incluindo a cópia e o reaproveitamento de trechos protegidos, exige autorização prévia e por escrito, observadas as permissões legais e as licenças aplicáveis. [Licença](LICENSE) · [Avisos de terceiros](THIRD_PARTY_NOTICES.md)
