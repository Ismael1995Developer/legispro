# PUBLIC TENANT RESOLUTION — resolução de tenant sem sessão

> Fase 1.2E (MT-4). Estratégia para as rotas públicas (`/api/website/**`, `/api/crm/track`, `/api/lawyers`) — visitante do site, sem login, sem `TenantMembership`. Complementa `TENANT_CONTEXT.md` (que resolve tenant a partir de um usuário autenticado); este documento cobre o caso em que não existe usuário nenhum.

## 1. O problema

Toda rota do painel resolve tenant a partir de `TenantMembership` de um usuário logado (`resolveTenantContext(userId)`). Uma rota pública não tem usuário — o único dado confiável disponível é **por qual domínio a requisição chegou**. Antes desta fase, `website/booking`, `website/availability`, `lawyers` e `crm/track` não resolviam tenant nenhum: liam/escreviam direto no banco sem filtro, e (booking/lawyers) consultavam `prisma.user` globalmente — qualquer usuário `bookable` de QUALQUER tenant podia ser selecionado como advogado por um visitante de QUALQUER outro tenant.

**Regra absoluta, igual à de `MULTITENANCY_SECURITY.md` seção 1**: o tenant de uma rota pública nunca pode vir do corpo da requisição, query string, ou qualquer valor que o visitante controla. `body.tenantId` não existe (de propósito) em nenhum payload público.

## 2. A estratégia: domínio → tenant via `Tenant.branding.domains`

`src/lib/tenant/public-resolution.ts`:

```ts
resolvePublicTenant(request: NextRequest): Promise<PublicTenant>
// = resolvePublicTenantByHost(extractPublicHost(request))
```

- **`extractPublicHost`**: lê `x-forwarded-host` primeiro (o proxy na frente do container pode reescrever `host` — ver `DEPLOY-CICD.md`), com `host` cru como fallback. Nunca lê um header adicional controlável livremente pelo visitante (ex.: nunca um `x-tenant-id`).
- **`resolvePublicTenantByHost`**: varre os tenants `status: "ACTIVE"` e procura, em `Tenant.branding.domains` (array de strings), o host normalizado (minúsculo, sem porta). `Tenant.branding` já existe no schema desde a Fase 1.1 (`Json?`, "destino da migração de identidade quando ela acontecer") — **nenhuma migração nova foi necessária** para este mecanismo.
- **Falha sempre fechada**: host ausente, domínio não mapeado em nenhum tenant, ou tenant encontrado porém não `ACTIVE` → `PublicTenantResolutionError` (404), nunca um tenant "padrão"/primeiro-da-lista. As rotas convertem isso em `{ success: false, error: "UNKNOWN_SITE" }` / `404`.

## 3. Por que não migração de schema

`branding.domains` é só mais uma chave dentro de um campo `Json?` já existente — cadastrar o domínio de um tenant é uma operação de dados (`PATCH` num futuro endpoint de configuração, ou uma escrita direta), não uma mudança de schema. Isso é deliberado: a arquitetura já suporta múltiplos domínios por tenant (útil para domínio próprio + subdomínio) sem precisar de uma tabela nova nesta fase.

## 4. Karine — mapeamento real

**Nenhuma linha de produção foi criada ou alterada nesta fase.** Não existe hoje, no ambiente de desenvolvimento/paralelo, um `Tenant` com `branding.domains` contendo o domínio real da Karine — o site da Karine em produção continua no deploy legado (`website-jur-dico-karine`), fora do escopo do LegisPro multi-tenant (ver `REPOSITORY_STRATEGY.md`). Quando Karine for efetivamente onboardada como tenant do LegisPro, o operador só precisa gravar `{"domains": ["karinepaulinoadvocacia.com.br", "www.karinepaulinoadvocacia.com.br"]}` no `branding` do `Tenant` correspondente — nenhum código muda.

## 5. Rotas migradas

| Rota                            | O que mudou                                                                                                                                                                                                                                                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/website/booking`     | Resolve tenant pelo domínio; advogado (`lawyerId`) precisa ser MEMBRO desse tenant (`tenantMemberships: { some: { tenantId, active: true } }`) — antes, qualquer usuário `bookable` de qualquer tenant; `getBookedSlots`/`booking.create` agora levam `tenantId`; `linkLeadConversion` só liga a um Lead do MESMO tenant. |
| `GET /api/website/availability` | Mesma resolução de tenant; `getBookedSlots(date, tenantId, lawyerId)` — a contagem de horários ocupados de um tenant nunca inclui bookings de outro.                                                                                                                                                                      |
| `GET /api/lawyers`              | Lista só usuários `bookable` MEMBROS do tenant resolvido pelo domínio — antes, todos os `bookable` do sistema inteiro.                                                                                                                                                                                                    |
| `POST /api/crm/track`           | Resolve tenant pelo domínio; `Lead.tenantId` gravado na criação; busca por `trackingCode` (upsert) e por e-mail (`linkLeadConversion`) agora filtradas por tenant.                                                                                                                                                        |

**Não migradas** (classificadas `NOT_APPLICABLE` — nunca tocam dado de tenant):

- `GET /api/website/bookings` — 100% dado mockado (`mockBookings`, `dynamic = "force-static"`), não lê o banco.
- `GET /api/specializations` — 100% dado mockado, mesma razão.
- `GET /api/geolocation` — proxy para provedores externos de geolocalização por IP, sem relação com tenant.

## 6. Cenários de teste cobertos

`src/app/api/website/booking/route.test.ts` (mock de `resolvePublicTenant`) prova que o advogado resolvido no servidor é sempre buscado com o filtro de tenant no `where` — o teste de payload malicioso (`lawyer.name`/`lawyer.email` injetados) continua passando, agora também provando que a query inclui `tenantMemberships`. Cenários adicionais recomendados para uma rodada futura com o banco paralelo (`legispro_paralelo_db`): Domain A → Tenant A (resolve certo); Domain A nunca cria registro em Tenant B; domínio desconhecido → 404, nunca cai num tenant default.
