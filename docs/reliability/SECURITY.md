# Segurança — controles e vulnerabilidades

Referências: OWASP Top 10 (2021), OWASP ASVS 4.0 (alvo L2, por se tratar de dados jurídicos e CPF), CWE.

> **Regra:** este arquivo é versionado. Aqui fica o **quê** e o **onde**, nunca o **como explorar**. A reprodução detalhada de cada `SEC-` está em `docs/reliability/private/SECURITY-FINDINGS.md`, que fica fora do Git e do Docker. Segredos nunca são copiados, nem aqui nem lá.

Linha de base: `a16a37f` mais o working tree de 26/11/2026. Convenções no [README.md](./README.md).

## Controles que já estão corretos (confirmados no código)

| Área              | Controle                                                                                                                                                             | Evidência                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Segredo JWT       | Sem fallback; lido de arquivo; o boot falha sem ele                                                                                                                  | `src/lib/jwt-secret.ts`                                                        |
| Cookies           | `httpOnly`, `secure` em produção, `sameSite: lax`                                                                                                                    | `src/lib/auth.ts:102-108`, `src/lib/tenant/context.ts:171-177`                 |
| Senhas            | bcrypt custo 10; hash fictício iguala o tempo de resposta para e-mail inexistente                                                                                    | `src/app/api/auth/login/route.ts:48-52,124`                                    |
| Reset de senha    | Código com HMAC, comparação em tempo constante, 15 min, uso único, 5 tentativas, 3 pedidos/h, resposta igual com ou sem conta; derruba sessões                       | `src/lib/auth/password-reset.ts`                                               |
| Revogação         | `sessionsInvalidatedAt` na troca e no reset de senha e na revogação pelo admin                                                                                       | `src/lib/users/repository.ts:554,618,666,693`                                  |
| Tenant            | Contexto sempre resolvido por `TenantMembership` no servidor; o cookie é só dica; switch valida membership                                                           | `src/lib/tenant/context.ts:118-165`, `src/app/api/auth/switch-tenant/route.ts` |
| Rotas do painel   | 162 rotas com guarda no servidor (`requireTenantPermission` / `requireAdmin` / `requireStaff`)                                                                       | `src/app/api/painel/**`                                                        |
| Rotas `[id]`      | As amostradas filtram por `tenantId` e checam escopo (agenda, documentos, clientes, processos, prazos, financeiro, acordos, contratos, usuários, tags, agendamentos) | —                                                                              |
| SQL               | Nenhum `$queryRawUnsafe` / `$executeRawUnsafe` / `Prisma.raw`; todo raw é tagged template (parametrizado)                                                            | `src/**`                                                                       |
| Escalonamento     | `assertCanGrant` / `assertCanGrantAll` e a guarda do último gestor de usuários                                                                                       | `src/lib/permissions`                                                          |
| Modo suporte      | Somente leitura, aplicado no middleware e em `requirePermission`, ligado a uma linha `SupportEntry`                                                                  | `src/middleware.ts`                                                            |
| Cron              | `x-cron-secret` com comparação em tempo constante; 503 sem segredo                                                                                                   | `src/lib/security/secret-compare.ts`                                           |
| Tokens de suporte | HMAC verificado primeiro, TTL ≤ 120 s, `jti` de uso único                                                                                                            | `src/lib/platform/support-token.ts`                                            |
| Uploads           | Allowlist por magic bytes (`file-type`), limites de tamanho, nome gerado pelo servidor; importações fora de `public/`                                                | `src/app/api/painel/upload/route.ts`, `src/lib/dados/storage.ts`               |
| SSRF              | `next/image` com `remotePatterns: []`; fetches do servidor só para hosts fixos                                                                                       | `next.config.ts`                                                               |
| Cabeçalhos        | `nosniff`, `X-Frame-Options: SAMEORIGIN`, COOP, HSTS, `poweredByHeader: false`; `/api` e `/painel` com `no-store`                                                    | `next.config.ts`, `src/middleware.ts:28-53`                                    |
| Docker            | Usuário não-root (uid 1001); secrets por arquivo; Postgres sem porta publicada; app em `127.0.0.1`                                                                   | `Dockerfile:127`, `deploy/legispro/docker-compose.yml`                         |
| Logs              | Redação de senha, token, cookie, segredo, CPF, CNPJ, e-mail e TOTP no logger pino (pouco adotado, ver OPS-002)                                                       | `src/lib/logging/redact.ts`                                                    |

## Resultado da Fase 3, bloco 2 (27/11/2026)

Cada item foi reproduzido antes da correção. Nos itens marcados "versão antiga", o teste novo rodou contra o arquivo do Git e **falhou**.

| ID      | Causa raiz                                                                                                                                                                        | Correção                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Prova                                                                                                                                                                                      |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SEC-004 | Três cópias pegavam o valor mais à esquerda do `X-Forwarded-For` (escrito pelo cliente) e caíam para `CF-Connecting-IP`/`X-Real-IP` sem contrato; o `Map` do limitador só crescia | `src/lib/security/client-ip.ts`: contrato explícito `LEGISPRO_TRUSTED_PROXY` (`x-real-ip`, `xff:N` pela direita, `cloudflare`, padrão `none`); validação IPv4/IPv6 com tamanho e saltos máximos; IPv6 agrupado por /64; sem contrato → balde `unknown` (falha fechada) com aviso em produção. Todos os consumidores (login, reset ×2, lista de espera, presença, owner, vitals, `crm/track`, `booking`) passam pelo `getClientIp()` central. Limitador com poda e teto de 50 mil chaves. Compose de produção declara `x-real-ip` | Reprodução da regra antiga: 300 tentativas com IP forjado, 0 bloqueadas. Com a correção: 180 bloqueadas nos três contratos. 24 testes, incluindo spoofing, injeção, IPv6 e teto de memória |
| SEC-005 | Trava global no banco por conta (qualquer um bloqueava a conta alheia); só conta existente travava; mensagem variava com o envio do e-mail; o SMTP segurava a resposta            | Trava em memória por **e-mail digitado + IP**, exista a conta ou não; mensagens fixas; e-mail de desbloqueio enviado sem `await`. Limite por conta (5 em 10 min) mantido contra força bruta distribuída                                                                                                                                                                                                                                                                                                                          | Versão antiga: 3 de 4 testes falham (enumeração, trava no IP, espera do SMTP). Os 4 casos antigos de trava foram reescritos para o contrato novo, com a mesma intenção                     |
| SEC-007 | Logout só apagava o cookie                                                                                                                                                        | `jti` em todo token; tabela `SessionRevocation` no Postgres (migration **aditiva** `20261126200000`, rollback `DROP TABLE`); revogação verificada **na mesma consulta** do usuário; token legado sem `jti` → revogação geral; linhas vencidas apagadas no próprio logout                                                                                                                                                                                                                                                         | Versão antiga: 4 de 4 testes de integração falham (cópia do token, isolamento entre dispositivos, legado, poda)                                                                            |
| SEC-015 | Sem limite na senha atual                                                                                                                                                         | 5 tentativas por usuário em 10 min (429)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Teste falhava (401 em vez de 429)                                                                                                                                                          |

**Dependências da infraestrutura (SEC-004):** a correção só vale com o contrato certo. A IA da VPS precisa confirmar que o NPM **sobrescreve** `X-Real-IP` com `$remote_addr` e que o app só é alcançável pelo proxy. Se houver Cloudflare na frente, o contrato muda para `cloudflare` (com a origem restrita a ela) ou `xff:2` (RUNBOOK).

**Riscos que continuam:**

- **SEC-005:** o limite **por conta** (5 em 10 min) ainda permite que um terceiro force um 429 temporário de até 10 min. É o preço da proteção contra força bruta distribuída; o Turnstile no login pode reduzir isso (backlog).
- **SEC-005 e SEC-004:** trava e limites ficam em memória por processo até a Fase 6 (Valkey).

## Varredura estática inicial — Fases 4 e 5 (27/11/2026)

Execução local, sem enviar código. Relatórios brutos em `docs/reliability/private/scans/`.

| Ferramenta           | Escopo                                                                                        | Resultado                                                               | Triagem                                                                                                                                                                                                                                                                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Semgrep CE 1.153.1   | 231 regras (6 próprias + `p/typescript`, `p/nodejsscan`, `p/jwt`, `p/secrets`), 1010 arquivos | 72 achados                                                              | **1 real:** SEC-024. **45** são o SEC-012 já conhecido (filtro de tenant opcional). **26 falsos positivos:** 10 da regra heurística de usuário (leituras), 9 random não secreto (ids de UI, seed, amostragem), 6 ReDoS em regex ancorada simples, e os demais. **2 arquivos sem cobertura** (erro de parser em `.tsx`: `DashboardBody` e `ExecutiveCards`) |
| Trivy 0.76.2 `fs`    | `package-lock.json` (produção), segredos, Dockerfile                                          | 29 vulnerabilidades, 0 segredos, 1 config                               | **SEC-025** (nodemailer, P1). Baixa exploração: postcss 8.4.31 (embutido no Next, só build), postcss-selector-parser (build), effect e deepmerge-ts (CLI do Prisma), uuid 8.3.2 (via exceljs). Dockerfile sem HEALTHCHECK: aceito (o compose tem)                                                                                                          |
| Trivy 0.76.2 `image` | `node:22-alpine` (base de runtime)                                                            | SO Alpine 3.24.4 sem HIGH/CRITICAL; 10 HIGH e 19 MEDIUM no npm embutido | **SEC-026**, **SEC-027**                                                                                                                                                                                                                                                                                                                                   |

## Vulnerabilidades e fragilidades

| ID      | Sev. | Título                                                                                                            | OWASP / CWE                 | Confiança                              | Status                                                                                                                                |
| ------- | ---- | ----------------------------------------------------------------------------------------------------------------- | --------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| SEC-001 | P0   | Credencial OAuth do Google dentro de `public/`                                                                    | A05 / CWE-538               | Confirmado                             | **Mitigado parcialmente**: arquivo movido e exposição verificada; falta rotacionar e revogar                                          |
| SEC-002 | P0   | Token de outra finalidade aceito como sessão                                                                      | A07 / CWE-287, CWE-345      | Confirmado                             | **Corrigido** (26/11, Fase 2), aguardando deploy                                                                                      |
| SEC-003 | P0   | Referência a usuário de outro escritório na agenda                                                                | A01 / CWE-639               | Confirmado                             | **Corrigido** (26/11, Fase 2), aguardando deploy e detecção de vínculos antigos                                                       |
| SEC-004 | P1   | Rate limit com IP de origem não confiável e memória sem limite                                                    | A07 / CWE-307, CWE-770      | Confirmado (código); proxy a verificar | **Corrigido** no código (Fase 3/2); depende da config. real do proxy                                                                  |
| SEC-005 | P1   | Resposta de login revela conta existente; bloqueio de conta alheia                                                | A07 / CWE-204, CWE-645      | Confirmado                             | **Corrigido** (Fase 3/2)                                                                                                              |
| SEC-006 | P1   | Ponte LeadForge com segredo estático reaproveitado para tokens de login                                           | A02, A07 / CWE-294, CWE-323 | Confirmado                             | Aberto                                                                                                                                |
| SEC-007 | P1   | Logout não revoga o token                                                                                         | A07 / CWE-613               | Confirmado                             | **Corrigido** (Fase 3/2); migration aditiva pendente de deploy                                                                        |
| SEC-008 | P2   | CSRF depende só de SameSite=Lax                                                                                   | A01 / CWE-352               | Confirmado                             | Aberto                                                                                                                                |
| SEC-009 | P2   | CSP permite script inline em produção                                                                             | A03 / CWE-1021              | Confirmado                             | Aberto                                                                                                                                |
| SEC-010 | P2   | 2FA implementado mas desligado                                                                                    | A07 / ASVS V2.8             | Confirmado                             | Aberto                                                                                                                                |
| SEC-011 | P2   | `JWT_SECRET` com várias finalidades; algoritmo não fixado                                                         | A02 / CWE-323               | Confirmado                             | **Parcial**: algoritmo fixado e state OAuth com chave derivada (Fase 2); reset de senha e cifra do Google ainda usam o segredo direto |
| SEC-012 | P2   | Repositórios retiram o filtro de tenant quando recebem `null`                                                     | A01 / CWE-639               | Confirmado (latente)                   | Aberto                                                                                                                                |
| SEC-013 | P1   | Gestor e departamento de usuário sem checagem de tenant                                                           | A01 / CWE-639               | **Confirmado** (Fase 2)                | **Corrigido** (26/11, Fase 2), aguardando deploy                                                                                      |
| SEC-014 | P2   | LGPD: sem exclusão de escritório e sem fluxo de titular; retenção indefinida                                      | LGPD art. 6º, 16, 18        | Confirmado                             | Aberto                                                                                                                                |
| SEC-015 | P3   | Troca de senha sem limite de tentativas da senha atual                                                            | A07 / CWE-307               | Confirmado                             | **Corrigido** (Fase 3/2)                                                                                                              |
| SEC-016 | P3   | Uploads de imagem públicos e sem escopo de tenant                                                                 | A01 / CWE-552               | Confirmado                             | Aceito com ressalva                                                                                                                   |
| SEC-017 | P3   | Segredos de dev literais; Postgres de dev em todas as interfaces                                                  | A05 / CWE-798               | Confirmado                             | Aberto                                                                                                                                |
| SEC-018 | P3   | Escritório público resolvido por `x-forwarded-host`                                                               | A05                         | Confirmado (baixo impacto)             | Aberto                                                                                                                                |
| SEC-019 | P2   | Papel `ADMIN` global, não por escritório                                                                          | A01 / CWE-269               | Hipótese                               | Hipótese                                                                                                                              |
| SEC-020 | —    | Webhook do Mercado Pago (fica no repositório da LeadForge)                                                        | A08                         | Fora do escopo do repo                 | Encaminhar                                                                                                                            |
| SEC-021 | —    | Dependências sem auditoria automatizada                                                                           | A06                         | Pendente (Fases 4, 5, 11)              | Varredura inicial feita (Fases 4/5); ver SEC-025 a SEC-027                                                                            |
| SEC-022 | P1   | Responsável de acordo de outro escritório                                                                         | A01 / CWE-639               | Confirmado (Fase 2)                    | **Corrigido** (26/11, Fase 2), aguardando deploy                                                                                      |
| SEC-023 | P3   | Servidor de dev escuta em todas as interfaces                                                                     | A05 / CWE-1327              | Confirmado (Fase 2)                    | **Corrigido** (Fase 2.1)                                                                                                              |
| SEC-024 | P3   | Decifragem AES-GCM sem tamanho de tag fixado                                                                      | A02 / CWE-310               | Confirmado (Semgrep, Fase 4)           | Aberto                                                                                                                                |
| SEC-025 | P1   | nodemailer 7.0.13 com 21 advisories (injeção SMTP por CRLF, leitura de arquivo/SSRF, ReDoS no parser de endereço) | A06 / CWE-1395              | Confirmado (Trivy, Fase 5)             | Aberto — upgrade isolado para ≥ 10.1.4                                                                                                |
| SEC-026 | P3   | npm dentro da imagem de runtime com 10 CVEs HIGH (não usado pelo app)                                             | A06                         | Confirmado (Trivy, Fase 5)             | Aberto                                                                                                                                |
| SEC-027 | P3   | Imagem-base `node:22-alpine` por tag, sem digest                                                                  | A08                         | Confirmado (Fase 5)                    | Aberto                                                                                                                                |

---

### SEC-001 — Credencial OAuth do Google dentro de `public/`

- **Módulo:** Integrações (Google Agenda) · **Categoria:** Exposição de segredos · **Severidade:** P0 · **Esforço:** P
- **Status:** Mitigado parcialmente em 26/11/2026. O arquivo saiu de `public/Api google Calendario/` para `secrets/google-oauth/`, e `/secrets/`, `client_secret_*.json` e `docs/reliability/private/` entraram no `.gitignore` e no `.dockerignore`.
- **Evidência:** o arquivo `client_secret_<id>.json` (credencial OAuth tipo "web") estava em `public/`. O Next serve essa pasta como estático, e ela não era coberta por `.gitignore` nem `.dockerignore`. `Dockerfile:87` copia `public/`.
- **Impacto:** qualquer um que acessasse o servidor de dev, ou uma imagem construída a partir deste working tree, obteria o client secret. As imagens do CI vêm do Git e não teriam o arquivo, porque ele não foi versionado.
- **Verificação da exposição anterior (26/11/2026, Fase 2):**

  | Vetor                                | Resultado                            | Evidência                                                                                                                                                                                                                                                        |
  | ------------------------------------ | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Histórico Git                        | **Nunca versionado**                 | `git log --all -S` pelo id do cliente e pelo prefixo `GOCSPX-`: 0 ocorrências em 669 commits, em todas as refs; sem stash                                                                                                                                        |
  | Imagens publicadas (Docker Hub)      | **Não contêm**                       | Construídas pelo CI a partir do Git, onde o arquivo nunca esteve                                                                                                                                                                                                 |
  | Imagens locais                       | **Nenhuma**                          | Não existe imagem do LegisPro construída nesta máquina                                                                                                                                                                                                           |
  | Artefatos de build (`.next`, `dist`) | **Não contêm**                       | Busca por nome e conteúdo sem resultado                                                                                                                                                                                                                          |
  | Arquivos públicos hoje               | **Removido**                         | `public/Api google Calendario/` não existe mais; nenhum outro arquivo do working tree contém o id ou um segredo do Google (fora de `secrets/`)                                                                                                                   |
  | Servidor de dev                      | **Possível exposição na rede local** | `npm run dev` roda `next dev` sem `-H`, então escuta em todas as interfaces (SEC-023). Entre 25/11 17:10 e 26/11, com o dev no ar, o arquivo pôde ser baixado por qualquer máquina da mesma rede, se o firewall permitiu. Não é possível verificar a posteriori. |

  Conclusão: sem evidência de vazamento para fora desta máquina. Ainda assim, a exposição na rede local não pode ser descartada, então **a rotação continua obrigatória**.

- **Correção pendente:** **rotacionar o client secret e revogar o antigo no Google Cloud Console** (ação do dono da conta) e atualizar `GOOGLE_OAUTH_CLIENT_SECRET` nos ambientes. O app lê a credencial de variáveis de ambiente, não do arquivo. O status continua "mitigado parcialmente" até essa confirmação.
- **Validação:**
  - `git check-ignore secrets/google-oauth/<arquivo>` confirma que o arquivo é ignorado. ✅
  - `GET /Api%20google%20Calendario/<arquivo>` retorna 404 em dev. ✅ (pasta removida)
  - O secret antigo foi revogado no console. ⏳

### SEC-002 — Token de outra finalidade aceito como sessão

- **Módulo:** Auth · **Categoria:** Autenticação/JWT · **Severidade:** P0 · **Esforço:** M · **Status:** **Corrigido** (26/11/2026, Fase 2), aguardando deploy
- **Evidência (antes):** `verifyToken` em `src/lib/auth.ts` aceitava qualquer JWT assinado com o segredo de sessão. `signGoogleOAuthState` em `src/lib/integracoes/google.ts` assinava com o mesmo segredo um token de outra finalidade, que circula em URL. `readSupportClaim` (`src/lib/platform/support-session.ts`) tinha a mesma verificação aberta.
- **Impacto:** um token de vida curta, que trafega fora do cookie, podia ser usado como sessão de administrador do escritório enquanto não expirasse.
- **Correção aplicada:**
  - Novo `src/lib/auth/session-token.ts`, a única verificação de sessão:
    - HS256 fixo (`algorithms`);
    - `exp` obrigatório;
    - `typ: "session"` obrigatório nos tokens novos;
    - qualquer token com `purpose` recusado;
    - campos de sessão com tipo checado.
  - `auth.ts` (`signToken`, `verifyToken`, sessão de suporte) e `support-session.ts` passam a usar esse módulo.
  - State do OAuth com **chave própria** (`getPurposeKey("google_oauth_state")` em `src/lib/jwt-secret.ts`, HMAC do segredo com rótulo), `typ: "oauth_state"`, `aud` fixo e HS256. Ele não verifica como sessão, e uma sessão não verifica como state.
  - **Transição:** sessões emitidas antes da correção (sem `typ`) continuam aceitas se tiverem o formato completo de sessão e nenhum `purpose`. Ninguém é deslogado no deploy. Os states em andamento (máx. 10 min) deixam de valer.
- **Auditoria dos mecanismos equivalentes:**

  | Mecanismo                                                                                                                               | Achado                                                                           |
  | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
  | Os 5 pontos que assinam ou verificam JWT (sessão, suporte, demo e owner via `setSessionCookie`/`setSupportSessionCookie`, state Google) | Todos cobertos pela correção                                                     |
  | `authenticateRequest` (Bearer legado)                                                                                                   | Sem chamador; também passa pela verificação nova                                 |
  | Reset de senha                                                                                                                          | HMAC de código, não JWT: não é intercambiável                                    |
  | Cifra dos tokens Google                                                                                                                 | Derivação de chave por scrypt, não token                                         |
  | Tokens de suporte e owner                                                                                                               | HMAC com o segredo da plataforma, com rótulos distintos: separados (ver SEC-006) |

- **Revisão da compatibilidade (Fase 2.1):**
  - **Histórico:** só 4 commits usaram `jwt.sign`, e só houve três tipos de JWT com este segredo: sessão, sessão de suporte e state do OAuth. O state **sempre** teve `purpose` e **nunca** teve `email`, desde a criação (`66b7a7e`). O ramo legado exige `email` e recusa `purpose`, então o state antigo nunca passa.
  - **Travas extras:** o token legado só vale se tiver `iat`, se `exp − iat` for de no máximo 10 dias (o maior TTL de sessão já emitido) e **antes de 20/12/2026** (`LEGACY_SESSION_SUNSET`). Depois dessa data, o ramo fica inerte, e quem ainda tiver sessão antiga faz login de novo. Não foi necessária invalidação em massa.
  - **Validação:** +4 testes (formato aceito; vida útil acima de 10 dias recusada; depois da data limite recusado, com o token novo ainda válido; state antigo recusado, inclusive com `email` forjado).
- **Pendência de limpeza:** remover o ramo legado depois de 20/12/2026.
- **Validação:** `src/lib/auth/session-token.test.ts`, com 17 testes:
  - state novo e state antigo recusados como sessão (`verifyToken`, `getSession`, `getCurrentUser`);
  - sessão recusada como state;
  - `purpose`, `typ` errado, HS512, `alg: none`, sem `exp`, expirado e campos com tipo errado recusados;
  - sessão legada aceita;
  - claim de suporte só vem de token de sessão.

  Prova de que o teste detecta a falha: a verificação antiga, reproduzida isoladamente, aceita o state como sessão.

### SEC-003 — Referência a usuário de outro escritório na agenda

- **Módulo:** Agenda · **Categoria:** IDOR/BOLA, vazamento entre tenants · **Severidade:** P0 · **Esforço:** P · **Status:** **Corrigido** (26/11/2026, Fase 2), aguardando deploy e detecção de vínculos antigos
- **Evidência (antes):** `src/lib/agenda/agenda-event-repository.ts` validava cliente e processo contra o tenant, mas não `responsibleId` nem `participantIds`. A leitura (`GET /api/painel/agenda/eventos/[id]`) devolvia nome e e-mail, e os lembretes (`reminder-repository.ts`) enviavam para quem estivesse vinculado.
- **Impacto:** com permissão de edição da agenda, era possível associar usuários de outros escritórios a um evento, expondo nome e e-mail deles e fazendo o sistema enviar lembretes a eles.
- **Correção aplicada (três camadas):**
  1. **Escrita:** `createAgendaEvent` e `updateAgendaEvent` chamam `assertActiveMembers` com o responsável (inclusive o padrão, quem cria) e todos os participantes. Resposta 400, com a mesma mensagem para "outro escritório" e "inexistente", sem gravar, sem push ao Google, sem aviso e sem lembrete.
  2. **Leitura:** o detalhe do evento só devolve responsável e participantes com vínculo ativo no escritório (`activeMemberOf` em `src/lib/tenant/assert-in-tenant.ts`). O formato da resposta não muda.
  3. **Envio:** os destinatários de lembrete são filtrados pelo mesmo critério. Um vínculo antigo não recebe e-mail.
- **Vínculos antigos:** a correção não apaga dados. `scripts/reliability/detectar-vinculos-cross-tenant.sql` lista, **somente leitura**, participantes e responsáveis de evento, responsáveis de acordo, gestores e departamentos ligados a outro escritório (só ids). A consulta foi validada no banco paralelo com um caso positivo plantado e desfeito. A limpeza é decisão à parte (RUNBOOK).
- **Mecanismos equivalentes auditados** (gravação de ID de usuário vindo da requisição):

  | Módulo                                                                                                                     | Situação                                               |
  | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
  | Prazos, audiências, processo (advogado responsável), contratos, lembretes de entidade, ações, casos, parceiros, importação | Já validavam                                           |
  | Acordos                                                                                                                    | **SEC-022**, corrigido                                 |
  | Usuários (gestor e departamentos)                                                                                          | **SEC-013**, corrigido                                 |
  | Convite do Google para audiência                                                                                           | Usa o responsável da audiência, já validado na escrita |

- **Listagens (Fase 2.1):** a agenda (`agenda/repository.ts`) e o kanban (`kanban-repository.ts`) passaram a usar `hideForeignResponsibles` (`src/lib/agenda/member-redaction.ts`): uma consulta de vínculo por listagem; responsável sem vínculo ativo aparece sem nome e sem id. A mudança nos dois arquivos do WIP é só a linha final de cada função. Validação: `member-redaction.test.ts` (3), caso de integração com agenda e kanban, e mutação (filtro desligado → 3 testes falham).
- **Validação:**
  - `src/lib/agenda/agenda-event-members.test.ts` (7 testes);
  - `src/lib/agenda/reminder-repository.test.ts` (+2 testes);
  - `src/lib/tenant/sec-003-agenda-members.integration.test.ts` (5 testes contra o banco paralelo: criação, edição, lembrete de vínculo antigo, acordo e usuário).
  - Teste de mutação: com a validação desligada, 8 testes falham.

### SEC-004 — Rate limit com IP de origem não confiável e memória sem limite

- **Módulo:** Auth/API pública · **Categoria:** Rate limit / brute force · **Severidade:** P1 · **Esforço:** M · **Status:** **Corrigido** (27/11/2026, Fase 3 bloco 2) — ver "Resultado da Fase 3, bloco 2"
- **Evidência:** `src/lib/rate-limit.ts:28-35` usa o valor mais à esquerda de `x-forwarded-for`. O `Map` em `:10-25` nunca remove chaves. Há cópias em `src/app/api/crm/track/route.ts:29-50` e `src/app/api/website/booking/route.ts:61-82`. O limite é por processo.
- **Impacto:** o limite por IP pode ser contornado, dependendo do proxy (o comportamento do NPM ainda precisa ser confirmado), e o crescimento de memória fica sem teto. O limite por conta (5 em 10 min) segue valendo.
- **Correção proposta:** IP do proxy confiável (`x-real-ip` do NPM ou o XFF mais à direita, com número de saltos configurável), armazenamento em Redis com TTL e fallback em memória com teto de chaves.
- **Validação:** teste unitário de `getClientIp` com XFF forjado; teste do limitador com Redis e sem Redis.

### SEC-005 — Resposta de login revela conta existente; bloqueio de conta alheia

- **Módulo:** Auth · **Categoria:** Enumeração / negação de serviço de conta · **Severidade:** P1 · **Esforço:** M · **Status:** **Corrigido** (27/11/2026, Fase 3 bloco 2) — ver "Resultado da Fase 3, bloco 2"
- **Evidência:** `src/app/api/auth/login/route.ts:123-129` (e-mail inexistente) contra `:146-154` (conta existente bloqueada), com respostas diferentes. Limite em `src/lib/auth/login-lock.ts:2`.
- **Impacto:** é possível descobrir quais e-mails têm conta e bloquear a conta de terceiros. Os e-mails de desbloqueio têm teto de 3/h.
- **Correção proposta:** resposta idêntica para conta inexistente e bloqueada (o aviso de bloqueio vai só por e-mail). Bloqueio progressivo por conta+IP em vez de bloqueio global da conta.
- **Validação:** teste: as respostas de "inexistente" e "bloqueada" são iguais em status, corpo e tempo aproximado.

### SEC-006 — Ponte LeadForge com segredo estático reaproveitado

- **Módulo:** Gestão SaaS/LeadForge · **Categoria:** Autenticação máquina-a-máquina / replay · **Severidade:** P1 · **Esforço:** G · **Status:** Aberto
- **Evidência:** `src/lib/modules/platform-secret.ts:13-21` e `src/app/api/platform/tenants/[slug]/provision/route.ts:57-64` usam o segredo bruto em cabeçalho, sem HMAC do corpo, timestamp ou nonce. O mesmo segredo é chave HMAC de tokens de suporte e de owner (`src/lib/platform/support-token.ts:42,59`, `src/app/api/platform/owner/enter/route.ts:47-51`). A comparação é em tempo constante.
- **Impacto:** o vazamento de um único cabeçalho (log de proxy, por exemplo) basta para emitir tokens de entrada como dono de qualquer escritório.
- **Correção proposta:**
  - Segredos separados por finalidade (chamadas de máquina e emissão de tokens).
  - Chamadas de máquina assinadas com HMAC(método + caminho + timestamp + sha256(corpo)), janela de ±5 min e nonce guardado em Redis (TTL de 10 min).
  - Exige mudança coordenada na LeadForge (outro repositório).
- **Validação:** testes de assinatura válida, expirada, repetida e com corpo alterado; o segredo de máquina não abre token de owner.

### SEC-007 — Logout não revoga o token

- **Módulo:** Auth · **Categoria:** Sessão · **Severidade:** P1 · **Esforço:** M · **Status:** **Corrigido** (27/11/2026, Fase 3 bloco 2) — ver "Resultado da Fase 3, bloco 2"
- **Evidência:** `src/app/api/auth/logout/route.ts:9-17` só apaga cookies. O JWT vale 7 dias (padrão, `src/lib/auth.ts:26`) ou 10 dias ("manter conectado").
- **Impacto:** um token copiado (dispositivo compartilhado, por exemplo) continua válido depois do logout.
- **Correção proposta:** `jti` na sessão e denylist em Redis até o `exp` (com a Fase 2). Sem Redis, cair para `sessionsInvalidatedAt`, que derruba todas as sessões do usuário. Avaliar também reduzir o TTL padrão.
- **Validação:** teste: depois do logout, o mesmo token é rejeitado.

### SEC-008 — CSRF depende só de SameSite=Lax

- **Módulo:** API/painel · **Categoria:** CSRF · **Severidade:** P2 · **Esforço:** M · **Status:** Aberto
- **Evidência:** nenhuma checagem de `Origin` ou `Sec-Fetch-Site` em `src/` nem em `src/middleware.ts`.
- **Impacto:** não cobre subdomínios irmãos no mesmo site nem rotas GET que alterem estado (inventário pendente).
- **Correção proposta:** no middleware, para métodos que alteram estado em `/api/painel` e `/api/auth`, exigir `Origin` igual ao host (allowlist) ou `Sec-Fetch-Site: same-origin`. Inventariar GETs que alteram estado.
- **Validação:** teste: POST com `Origin` estranho recebe 403; o mesmo POST com `Origin` próprio recebe 200.

### SEC-009 — CSP permite script inline em produção

- **Módulo:** Frontend · **Categoria:** XSS (defesa em profundidade) · **Severidade:** P2 · **Esforço:** G · **Status:** Aberto
- **Evidência:** `next.config.ts:138`: `script-src 'self' 'unsafe-inline'` sem nonce. Os dois `dangerouslySetInnerHTML` existentes são seguros (`src/app/page.tsx:96`, `src/components/CriticalCSS.tsx`).
- **Correção proposta:** CSP com nonce via middleware (padrão do Next 15), primeiro em modo `Report-Only`.
- **Validação:** zero violações em Report-Only por uma semana, depois ativação.

### SEC-010 — 2FA implementado mas desligado

- **Módulo:** Auth · **Categoria:** Autenticação · **Severidade:** P2 · **Esforço:** G · **Status:** Aberto
- **Evidência:** `src/lib/auth/totp/*` está atrás de `TOTP_2FA_ENABLED` (`feature-flag.ts:9-12`). Nada em `src/app` o importa.
- **Correção proposta:** ligar a 2FA opcional, e obrigatória para administradores do escritório e para o Platform Master.
- **Validação:** testes de login com 2FA; recuperação com códigos de backup.

### SEC-011 — `JWT_SECRET` com várias finalidades; algoritmo não fixado

- **Módulo:** Auth/Integrações · **Categoria:** Gestão de chaves · **Severidade:** P2 · **Esforço:** M · **Status:** **Parcial**. Na Fase 2, todo `jwt.verify` passou a fixar HS256, e o state OAuth ganhou chave derivada por finalidade (`getPurposeKey`). Faltam o HMAC do reset e a cifra dos tokens Google.
- **Evidência:** o mesmo segredo é chave do HMAC de reset (`src/lib/auth/password-reset.ts:35`) e deriva a chave de cifra dos tokens Google (`src/lib/integracoes/crypto.ts:22`). O TOTP já tem chave própria (ADR-0002).
- **Impacto:** comprometer um segredo afeta tudo. Rotacioná-lo torna ilegíveis os tokens Google guardados.
- **Análise (Fase 2.1, 26/11/2026):**

  | Mecanismo                           | Construção                                                                                  | Reutilização                                             | Expiração | Revogação                            | Risco residual                                                                                                                                                                                                                                                                                                |
  | ----------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------- | --------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Código de reset (6 dígitos)         | HMAC-SHA256 com chave `JWT_SECRET:userId`, comparação em tempo constante                    | Uso único (`usedAt`); novo pedido invalida os anteriores | 15 min    | Derruba as sessões ao trocar a senha | Só o acoplamento da chave                                                                                                                                                                                                                                                                                     |
  | Link de definir senha (convite)     | 32 bytes aleatórios + o mesmo HMAC                                                          | Uso único; novo link invalida os anteriores              | 72 h      | Idem                                 | Idem                                                                                                                                                                                                                                                                                                          |
  | Código de desbloqueio do login      | O mesmo mecanismo do reset                                                                  | Idem                                                     | 15 min    | —                                    | Idem                                                                                                                                                                                                                                                                                                          |
  | Refresh token do Google (`Setting`) | AES-256-GCM, IV aleatório, tag de autenticação, chave `scryptSync(JWT_SECRET, rótulo fixo)` | —                                                        | Do Google | Reconectar o Google                  | **Acoplamento:** quem obtém `JWT_SECRET` e o banco lê os tokens. **Rotação:** trocar `JWT_SECRET` deixa todos ilegíveis (o Google para de sincronizar sem aviso). **Sem id de chave** no prefixo `enc:v1:`. **Texto puro legado** ainda é aceito. `scryptSync` a cada uso bloqueia o event loop por alguns ms |

- **Plano por severidade:**
  1. **SEC-011a (P2), cifra dos tokens Google:**
     - chave própria por arquivo (`GOOGLE_TOKEN_KEY_FILE`), no mesmo padrão do TOTP (ADR-0002), com id de chave no prefixo (`enc:v2:<kid>:`);
     - leitura que aceita v1 (chave antiga derivada) e v2, e regrava em v2 na próxima escrita;
     - chave derivada memorizada (sem `scryptSync` por chamada);
     - rodar antes `scripts/reliability/verificar-tokens-google-texto-puro.sql` em produção (somente leitura) para medir o texto puro legado.
  2. **SEC-011b (P3), HMAC de reset, convite e desbloqueio:** trocar a chave por `getPurposeKey("password_reset")`, verificando com a chave nova e, como reserva, com a antiga, durante 72 h (o prazo do link de convite). Assim nenhum convite em circulação é invalidado no deploy. Depois, remover a reserva.
  3. **Já feito na Fase 2:** algoritmo fixado em todo `jwt.verify`; state OAuth com chave derivada.
- **Validação planejada:** testes de rotação (token v1 lido e regravado em v2; JWT_SECRET trocado não quebra os tokens Google depois da migração); teste de convite emitido antes da troca de chave ainda válido dentro de 72 h.

### SEC-012 — Repositórios retiram o filtro de tenant quando recebem `null`

- **Módulo:** Multi-tenancy · **Categoria:** Isolamento (latente) · **Severidade:** P2 · **Esforço:** M · **Status:** Aberto
- **Evidência:** o padrão `where: tenantId ? { id, tenantId } : { id }` aparece em `src/lib/clientes/client-repository.ts:112,158,185`, `src/lib/acordos/repository.ts:901,981,1390`, `src/lib/contracts/repository.ts:77` e `src/lib/atendimentos/repository.ts:114`. Hoje todas as rotas amostradas passam o tenant.
- **Correção proposta:** tornar `tenantId: string` obrigatório nas assinaturas. O TypeScript aponta os chamadores.
- **Validação:** `npm run typecheck` verde, sem `string | null` nesses repositórios.

### SEC-013 — Gestor e departamento de usuário sem checagem de tenant

- **Módulo:** Usuários · **Categoria:** IDOR/BOLA · **Severidade:** P1 (era P2 como hipótese; confirmado como a mesma classe do SEC-003) · **Esforço:** P · **Status:** **Corrigido** (26/11/2026, Fase 2), aguardando deploy
- **Evidência (antes):** `createUser` e `updateUser` em `src/lib/users/repository.ts` gravavam `managerId`, `primaryDepartmentId` e `additionalDepartmentIds` sem checagem. `users/validation.ts` só exige inteiro positivo. Os departamentos são listados na tela sempre por `tenantId`.
- **Impacto:** quem tem `users:MANAGE` podia ligar um usuário a gestor ou departamento de outro escritório (integridade e exposição do vínculo). Os filtros de escopo seguem filtrando por tenant, então não há leitura de dados de outro escritório por esse caminho.
- **Correção aplicada:**
  - `assertUserRelationsInTenant`: gestor com vínculo ativo no escritório; departamentos com o `tenantId` do escritório. A checagem roda depois das travas de autorização e antes de qualquer gravação.
  - Na edição, só o que **muda** é revalidado, para que um dado legado (departamento com `tenantId` nulo, DB-003) não impeça salvar outras alterações.
- **Validação:** `src/lib/users/repository.test.ts` (+4 testes) e o caso de usuário em `src/lib/tenant/sec-003-agenda-members.integration.test.ts`.

### SEC-022 — Responsável de acordo de outro escritório

- **Módulo:** Financeiro/Acordos · **Categoria:** IDOR/BOLA · **Severidade:** P1 · **Esforço:** P · **Status:** **Corrigido** (26/11/2026, Fase 2), aguardando deploy
- **Evidência (antes):** `createAgreement` e `updateAgreement` (`src/lib/acordos/repository.ts`) gravavam `responsibleId` vindo da requisição. `assertRelations` só checava cliente e processo. Encontrado na auditoria dos mecanismos equivalentes ao SEC-003.
- **Impacto:** com permissão sobre acordos, era possível vincular usuário de outro escritório como responsável e ver o **nome** dele na listagem (`responsible: { select: { name } }`). Não há envio de e-mail por esse vínculo.
- **Correção aplicada:** `assertResponsibleInTenant` chama `assertActiveMembers` na criação e na edição, antes de gravar.
- **Validação:**
  - `src/lib/acordos/repository.responsible-tenant.test.ts` (3 testes);
  - caso de acordo no teste de integração;
  - a consulta de detecção cobre vínculos antigos.

### SEC-023 — Servidor de dev escuta em todas as interfaces

- **Módulo:** Ambiente de desenvolvimento · **Categoria:** Configuração · **Severidade:** P3 · **Esforço:** P · **Status:** **Corrigido** (26/11/2026, Fase 2.1)
- **Evidência (antes):** `src/dev-single-instance.js` rodava `next dev -p 3200` sem `-H`, e o Next escutava em todas as interfaces. `dev:turbo` e `dev:erp` também.
- **Impacto:** com o dev no ar, `public/` e a API ficavam acessíveis à rede local. Foi o caminho possível de exposição do SEC-001.
- **Correção aplicada:** `src/dev-host.js` decide o host. O padrão é `127.0.0.1`; a rede local só com `LEGISPRO_DEV_HOST=0.0.0.0`, com aviso no console. O valor é validado contra injeção de comando, porque o `spawn` usa `shell: true`. `dev:turbo` e `dev:erp` ganharam `-H 127.0.0.1`.
- **Validação:** `src/dev-host.test.ts` (3 testes, incluindo tentativas de injeção). `next dev -p 3277 -H 127.0.0.1` verificado com `netstat`: escuta só em `127.0.0.1:3277`.

### SEC-014 — LGPD: exclusão, titular e retenção

- **Módulo:** Plataforma/Dados · **Categoria:** Privacidade · **Severidade:** P2 · **Esforço:** GG · **Status:** Aberto
- **Evidência:** não há exclusão de escritório (`tenant.delete` não existe) nem fluxo de pedido de titular. Existe exportação administrativa em `dados/exportar-completo`. Retenção indefinida: ver DB-002 (inclui `DataImportRow.rawData` com CPF).
- **Correção proposta:** política de retenção e de encerramento de contrato, definida com o jurídico, seguida dos jobs.
- **Validação:** política aprovada e jobs testados no Postgres paralelo.

### SEC-015 — Troca de senha sem limite de tentativas

- **Módulo:** Auth · **Severidade:** P3 · **Esforço:** P · **Status:** **Corrigido** (27/11/2026, Fase 3 bloco 2) — ver "Resultado da Fase 3, bloco 2"
- **Evidência:** `src/app/api/painel/perfil/senha/route.ts` leva a `src/lib/users/repository.ts:637-649`, sem rate limit na verificação da senha atual.
- **Correção proposta:** `isRateLimited("pwchange:user:<id>", 10min, 5)`.
- **Validação:** teste: a 6ª tentativa recebe 429.

### SEC-016 — Uploads de imagem públicos e sem escopo de tenant

- **Módulo:** Uploads · **Severidade:** P3 · **Esforço:** — · **Status:** Aceito com ressalva
- **Evidência:** `src/app/api/painel/upload/route.ts:26,90-99` grava em `public/uploads` com nome aleatório. É usado para avatar e imagem de blog.
- **Ressalva:** nunca reutilizar essa rota para documento de cliente. Documentos ficam fora de `public/`, com autorização no download.
- **Validação:** nenhuma rota de documento jurídico grava em `public/` (checar em revisão).

### SEC-017 — Segredos de dev literais; Postgres de dev em todas as interfaces

- **Severidade:** P3 · **Esforço:** P · **Status:** Aberto
- **Evidência:** `docker-compose.dev.yml:19`, `docker-compose.legispro-paralelo.yml:27` (senha de dev literal, portas 5435/5434 em `0.0.0.0`) e `.github/workflows/ci.yml:23-25` (placeholders de teste). Produção usa `*_FILE`.
- **Correção proposta:** bind em `127.0.0.1` nos composes de dev.
- **Validação:** `docker compose config` mostra `127.0.0.1:`.

### SEC-018 — Escritório público resolvido por `x-forwarded-host`

- **Severidade:** P3 · **Status:** Aberto
- **Evidência:** `src/lib/tenant/public-resolution.ts:53-55`.
- **Impacto:** baixo; só seleciona dados públicos.
- **Correção proposta:** confiar no cabeçalho só quando vier do proxy, ou usar `host` com allowlist.

### SEC-019 — Papel `ADMIN` global (Hipótese)

- **Severidade:** P2 · **Status:** Hipótese
- **Evidência a confirmar:** `src/lib/auth.ts:382` concede escopo ALL por `User.role === "ADMIN"`, que não é por escritório. É seguro enquanto cada usuário tiver uma única membership. Verificar se o bootstrap do Master ou o provisionamento criam uma segunda.

### SEC-020 — Webhook do Mercado Pago

- **Status:** Encaminhar. O webhook fica na LeadForge (`docs/legispro/BILLING_MERCADO_PAGO.md:7,17`). Auditar assinatura, idempotência e replay naquele repositório, que está fora deste escopo.

### SEC-021 — Dependências sem auditoria automatizada

- **Status:** Aberto (Fases 4, 5 e 11).
- **Leitura manual inicial (hipóteses):** `next` 15.5.29 parece posterior às correções conhecidas; `jsonwebtoken` 9.0.2 é atual; `exceljs` 4.4.0 está sem manutenção ativa. Confirmar com `npm audit --omit=dev` e trivy local.

### SEC-024 — Decifragem AES-GCM sem tamanho de tag fixado

- **Módulo:** Integrações / Auth (TOTP) · **Categoria:** Criptografia · **Severidade:** P3 · **Esforço:** P · **Status:** Aberto
- **Evidência:** `createDecipheriv("aes-256-gcm", …)` sem `{ authTagLength: 16 }` em `src/lib/integracoes/crypto.ts:46` e `src/lib/auth/totp/crypto.ts:169` (Semgrep `gcm-no-tag-length`).
- **Impacto:** o Node aceita tags curtas (a partir de 4 bytes). Quem consegue **gravar** no banco teria chance maior de forjar um valor cifrado (refresh token do Google, segredo TOTP). Exige escrita no banco, por isso P3.
- **Correção proposta:** `{ authTagLength: 16 }` na cifra e na decifra, e recusar tag com tamanho diferente. Entra junto com o SEC-011a (nova chave do Google).
- **Validação:** teste com tag de 4 bytes recusada.

### SEC-025 — nodemailer 7.0.13 vulnerável

- **Módulo:** E-mail · **Categoria:** Dependência vulnerável · **Severidade:** P1 · **Esforço:** M · **Status:** Aberto
- **Evidência:** Trivy, 21 advisories (relatório privado). Entre eles: injeção de comando SMTP por CRLF em opções de transporte e `envelope`, CRLF em cabeçalhos `List-*`, leitura de arquivo e SSRF por `resolveContent`, desvio de validação de domínio do destinatário e várias complexidades quadráticas no parser de endereço.
- **Exploração no LegisPro:** relevante. O sistema envia e-mail com endereços e textos vindos de usuários (formulário público de agendamento, títulos de evento, nomes). O parser de endereço é exposto a entrada externa.
- **Correção proposta:** upgrade **isolado** para ≥ 10.1.4 (salto de versão maior), revisando as quebras de API, com os testes de e-mail (`src/lib/email`) e um envio real para um SMTP de teste. Sem atualização em massa. Até lá: validar e-mails de entrada (já há zod) e nunca passar `attachments`/`path` vindos do usuário.
- **Validação:** Trivy sem advisories de nodemailer; testes de e-mail verdes.

### SEC-026 — npm na imagem de runtime

- **Severidade:** P3 · **Esforço:** P · **Status:** Aberto
- **Evidência:** Trivy na `node:22-alpine`: 10 HIGH e 19 MEDIUM em `brace-expansion`, `pacote`, `sigstore`, `ip-address`, `picomatch` e outros, todos do npm embutido. O app roda `node server.js` e não usa npm em runtime.
- **Correção proposta:** no estágio `runner` do Dockerfile, remover o npm (`rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx`), conferindo que o entrypoint (`prisma migrate deploy` via `node`) não depende dele.
- **Validação:** Trivy na imagem final sem esses pacotes; smoke test do container.

### SEC-027 — Imagem-base por tag

- **Severidade:** P3 · **Esforço:** P · **Status:** Aberto
- **Evidência:** `Dockerfile:2` usa `FROM node:22-alpine`. A tag muda com o tempo, e o build não é reproduzível.
- **Correção proposta:** fixar por digest (`node:22-alpine@sha256:…`), com atualização deliberada (dependabot na Fase 11). Digest observado em 27/11/2026: `sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a`.
- **Validação:** build reproduzível; Trivy no digest fixado.
