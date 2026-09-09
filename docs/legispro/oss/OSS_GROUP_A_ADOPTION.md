# OSS Group A — Fundação de Produtividade, Segurança e Operação

Auditoria exata das dependências do Grupo A antes de qualquer instalação. Cada versão foi validada contra o registro npm (`npm view`), a base de vulnerabilidades OSV.dev e o repositório oficial — nunca só o README. Baseline do projeto no momento desta auditoria: Next.js `15.5.25`, React `19.1.0`, TypeScript `5.9.3`, runtime Docker `node:20-alpine` (`Dockerfile`).

**Regra que já eliminou candidatos**: qualquer versão que exigisse `engines.node >= 22` foi descartada em favor da última versão anterior compatível com `node:20-alpine` — trocar a imagem base do Docker é mudança de infraestrutura, fora do escopo desta fase.

## Tabela

| Biblioteca                  | Versão exata | Licença | Node mínimo                                | Módulo                    | Uso planejado                                                              | Risco       | Decisão                          |
| --------------------------- | ------------ | ------- | ------------------------------------------ | ------------------------- | -------------------------------------------------------------------------- | ----------- | -------------------------------- |
| `file-type`                 | `21.3.4`     | MIT     | `>=20`                                     | ESM                       | Detectar tipo real do arquivo pelo binário em uploads                      | Baixo       | ADOTAR                           |
| `pino`                      | `10.3.1`     | MIT     | (nenhum declarado, compatível com Node 20) | CJS                       | Logger central estruturado, com redaction obrigatório                      | Médio\*     | ADOTAR                           |
| `otplib`                    | `13.5.0`     | MIT     | (nenhum declarado)                         | ESM (módulos `@otplib/*`) | Geração/verificação TOTP — só fundação, 2FA desligado                      | Alto\*\*    | FUNDAÇÃO NESTA FASE, sem ativar  |
| `qrcode`                    | `1.5.4`      | MIT     | `>=10.13.0`                                | CJS                       | Gerar QR code do setup TOTP (data URL, server-side)                        | Baixo       | ADOTAR (junto com otplib)        |
| `@react-email/components`   | `1.0.12`     | MIT     | `>=20.0.0`                                 | ESM                       | ~~Componentes de template de e-mail~~                                      | —           | **DESCARTADA — ver nota abaixo** |
| `@react-email/render`       | `2.1.0`      | MIT     | `>=20.0.0`                                 | ESM                       | Renderizar template React (JSX escrito à mão) → HTML + texto puro          | Baixo       | ADOTAR                           |
| `react-email` (CLI/preview) | `6.9.5`      | MIT     | —                                          | —                         | Só devDependency, preview local dos templates — nunca importado em runtime | Nenhum      | ADOTAR (dev only)                |
| `p-queue`                   | `9.3.3`      | MIT     | `>=20`                                     | ESM                       | Limitar concorrência de operações externas (e-mail, docs, APIs)            | Baixo       | ADOTAR                           |
| `p-retry`                   | `7.1.1`      | MIT     | `>=20`                                     | ESM                       | Retry com backoff só para erros transitórios classificados                 | Médio\*\*\* | ADOTAR                           |

\* Risco do pino é sobre vazamento de segredo/PII em log se a redaction não for aplicada — mitigado pela lista de redact obrigatória (seção OSS-A3).
\*\* otplib/qrcode tratam segredo TOTP (dado sensível, precisa criptografia reversível, nunca plaintext em log) — por isso esta fase entrega só arquitetura/schema/services com testes, sem migration em produção e sem ativação.
\*\*\* p-retry pode duplicar efeitos colaterais se aplicado a operação não-idempotente — mitigado pela lista explícita do que NUNCA pode ter retry automático (seção OSS-A6).

### Nota — `@react-email/components` descartada durante a instalação

A auditoria inicial (feita antes de instalar) marcou `@react-email/components@1.0.12` como ADOTAR. Ao rodar `npm install`, o próprio npm emitiu aviso de depreciação — **não era o aviso padrão de "versão antiga, suba para a nova"**; é o texto fixo que o npm usa para pacote removido/desconsiderado pelo mantenedor ("Package no longer supported. Contact Support..."). Investigação (registro npm cru + issue [resend/react-email#3556](https://github.com/resend/react-email/issues/3556)) revelou:

- Todos os pacotes `@react-email/*` de componentes individuais (incluindo `@react-email/components`) foram descontinuados a favor de importar tudo do pacote unificado `react-email` (v6+).
- **Mas** importar componentes de `react-email` em runtime tem um bug ativo, não corrigido: o entry point principal puxa `prismjs`, `marked` e `tailwindcss` para o bundle mesmo sem usar nenhum dos três — um caso relatado inflou o bundle de uma function serverless em ~80MB. Só existe uma PR em andamento (#3643), sem release confirmado.

**Decisão final**: não instalar nenhum pacote de componentes prontos. Os templates desta fase são JSX escrito à mão (tabelas + estilo inline — o padrão real por trás de qualquer biblioteca de componentes de e-mail, dado que clientes de e-mail não suportam CSS moderno) renderizados só com `@react-email/render` (não depreciado, sem o bug de bundle). `react-email` continua como devDependency exclusivamente para o preview local (`email dev`), nunca importado pelo código da aplicação.

## Por que nenhuma foi descartada por licença

Todas MIT. Nenhuma GPL/AGPL/SSPL/Commons Clause/BSL/source-available/custom encontrada nas versões escolhidas nem em nenhuma versão mais recente pesquisada. Confirmado no campo `license` do `package.json` publicado de cada pacote (`npm view <pkg>@<versão> license`), não só no badge do README.

## Vulnerabilidades conhecidas

Consultado [OSV.dev](https://osv.dev) (`POST /v1/query`) para `{pacote, ecosystem: npm, versão exata}` de todas as 9 entregas acima: **zero vulnerabilidades conhecidas** em qualquer uma das versões escolhidas.

## Dependências transitivas — pontos de atenção

- **pino**: só dependências do próprio ecossistema pino (`sonic-boom`, `thread-stream`, `pino-abstract-transport`, etc.) — nenhuma dependência externa de terceiros preocupante. `thread-stream` usa Worker Threads do Node para I/O assíncrono de log; funciona em `node:20-alpine`, mas é um ponto a observar em produção (não testado sob carga nesta fase).
- **qrcode**: `pngjs` (geração de PNG) + `dijkstrajs` (algoritmo de roteamento do QR) — ambas puras em JS, sem binário nativo. `yargs` é dependência só do CLI do pacote (`qrcode <file>`), não entra no caminho de código que vamos usar (API `toDataURL`/`toBuffer`).
- **otplib 13.x**: arquitetura modular (`@otplib/core`, `@otplib/hotp`, `@otplib/totp`, `@otplib/uri`, `@otplib/plugin-base32-scure`, `@otplib/plugin-crypto-noble`) — mudança grande desde a série 12.x (monolítica). `@otplib/plugin-crypto-noble` usa a família `@noble/*` (crypto pura em JS, auditada, amplamente usada — inclusive já indiretamente presente no ecossistema npm via outras libs de criptografia).
- **file-type**: sem dependências de terceiros na versão 21.x (puro).
- **p-queue / p-retry**: sem dependências de terceiros — pacotes minimalistas do Sindre Sorhus, cadeia de dependência praticamente zero.
- **@react-email/**: dependem de primitivas do próprio React (`react`, `react-dom` como peer deps) — nenhuma versão testada conflita com React 19.1.0 já usado no projeto.

## Manutenção

Todos os 9 pacotes tiveram publicação nos últimos ~13 meses (a mais antiga é `qrcode@1.5.4`, novembro/2025 — pacote maduro e estável, sem necessidade de releases frequentes). Mantenedores: Sindre Sorhus (`file-type`, `p-queue`, `p-retry` — um dos mantenedores mais ativos e confiáveis do ecossistema npm), equipe Pino (`pino`), Resend (`@react-email/*` — empresa por trás do produto, mantém ativamente), `yeojz` (`otplib`, projeto estabelecido de longa data para TOTP/HOTP em Node).

## Impacto Docker

Nenhuma das 9 dependências requer binário nativo/compilação (`node-gyp`) — todas são JS/TS puro (ou usam crypto/worker-threads nativos do próprio Node). Não deveria alterar o tamanho ou a complexidade do `Dockerfile` além de entrarem no `npm ci` normal. Nenhuma imagem base precisa mudar.

## Execução server/client

Todas as 9 bibliotecas desta fase são **server-only** (uploads, logging, TOTP, e-mail, filas, retry) — nenhuma delas deve ser importada em código client-side. `@react-email/components` é renderizado no servidor (`render()` retorna string HTML) antes de qualquer envio; o componente React em si nunca chega ao bundle do cliente.

## Risco LGPD por biblioteca

- **pino**: alto se mal configurado — mitigado com redaction obrigatória (seção OSS-A3) para senha, token, JWT, CPF/CNPJ, e-mail quando desnecessário, conteúdo de documento.
- **otplib/qrcode**: segredo TOTP é dado sensível — precisa criptografia reversível no banco (nunca plaintext, nunca só hash — hash serve para senha, não para um segredo que precisa ser lido de volta para validar o código TOTP).
- **file-type**: nenhum — só inspeciona bytes do arquivo, não persiste nem loga conteúdo.
- **@react-email/**: nenhum risco novo — os templates recebem os mesmos dados que o sistema de e-mail atual já manipula.
- **p-queue/p-retry**: nenhum direto.

## Impacto multi-tenant

Nenhuma das 9 bibliotecas tem noção de tenant — são utilitários genéricos. A responsabilidade de preservar `tenantId`/RBAC/`TenantMembership` é 100% da camada de integração que vamos escrever (loggers recebem `tenantId` como campo estruturado, filas devem carregar `tenantId` em cada item, templates de e-mail recebem dados já resolvidos no contexto do tenant correto). Testes de isolamento cross-tenant cobrem essa integração, não a biblioteca em si (seção OSS-A8).

## OSS-A8 — Verificação de isolamento multi-tenant

Revisão de cada arquivo tocado nesta fase (`git diff 9488c16..HEAD --stat`)
contra o modelo de tenant existente (`Tenant`/`TenantMembership`,
`prisma/schema.prisma:102`) e o guard `requireStaff()`/`requireAuth()`
(`src/lib/auth.ts`):

- **`src/lib/uploads/file-type-guard.ts`** + rota
  `src/app/api/painel/upload/route.ts`: a rota já exigia
  `requireStaff()` antes desta fase — **não alterado**. A mudança desta
  fase troca só a fonte da extensão gravada (bytes reais em vez do
  `Content-Type` do browser); não introduz nem remove nenhum filtro por
  tenant. O arquivo salvo já não carregava `tenantId` antes (é um upload
  genérico, associado a uma entidade tenant-aware só depois, no destino —
  ver comentário na própria rota) — nenhuma regressão possível aqui porque
  nenhum caminho de dado por tenant foi tocado.
- **`src/lib/logging/logger.ts`**: `createLogger(context)` aceita
  `context: LogContext` livre — quem chamar decide os campos (`route`,
  `userId`, `tenantId` etc.). Não lê nem infere tenant sozinho, então não
  há como vazar de um tenant para outro através do logger; o único uso
  real desta fase (`src/lib/api.ts`, `handleApiError`) não inclui
  `tenantId` ainda (fora de escopo popular isso agora — nenhuma rota foi
  migrada para passar contexto de tenant ao logger nesta fase).
- **`src/lib/email/*`**: templates (`user-invite.tsx`/`reminder.tsx`) e
  `sendTemplatedEmail` recebem só os dados já resolvidos pelo chamador
  (nome, e-mail, URL) — nunca consultam o banco, nunca resolvem tenant
  sozinhos. Isolamento é responsabilidade de quem monta os `props`, não
  do template (documentado no comentário de `user-invite.tsx`).
- **`src/lib/runtime/queue.ts` / `retry.ts`**: genéricos, sem noção de
  tenant — operam sobre a função (`fn`) que o chamador passa; qualquer
  dado de tenant que `fn` fechar sobre (closure) continua isolado da
  mesma forma que estaria sem a fila/retry no meio.
- **`src/lib/auth/totp/*`**: a credencial TOTP é escopada por `userId`
  (`@unique` no schema proposto, § arquitetura), no mesmo nível que
  `User.passwordHash` — **não** por tenant, deliberadamente: `User` é a
  identidade de login (compartilhada entre os tenants de quem tem
  múltiplas `TenantMembership`), então 2FA protege o login, não um
  tenant específico — mesma escolha que já existe para senha. Nenhuma
  função do serviço aceita ou deriva `tenantId`; `TotpPersistencePort`
  também não. Não há caminho de dado cross-tenant possível porque não há
  dado de tenant nenhum neste módulo.

**Conclusão**: nenhum caminho cross-tenant foi criado ou alterado nesta
fase. Nenhum dos 9 pacotes do Grupo A tem noção de tenant — permanece
responsabilidade da camada de integração (não da biblioteca) preservar o
escopo, como já registrado na seção "Impacto multi-tenant" acima.

## Grupo B — candidatos de produtividade (SOMENTE REGISTRO, NÃO INSTALAR NESTA FASE)

| Pacote               | Uso pretendido                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cmdk`               | Command Palette / `Ctrl+K`                                                                                                                        |
| `react-hotkeys-hook` | Atalhos de teclado globais                                                                                                                        |
| `@dnd-kit/*`         | Kanban e organização visual (já em uso parcial no projeto)                                                                                        |
| `fuse.js`            | Busca fuzzy client-side para conjuntos pequenos/locais — **nunca** substituto de busca adequada no PostgreSQL para conjuntos grandes multi-tenant |
| `react-window`       | Virtualização de listas extensas                                                                                                                  |

Nenhuma instalada, nenhuma referenciada em código nesta fase.
