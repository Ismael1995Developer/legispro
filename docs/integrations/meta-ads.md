# Integração Meta (Marketing API + Conversions API)

Duas integrações independentes com a Meta, cada uma com seu próprio token:

1. **Marketing API / Ads Insights API** (seções 1-13) — sincroniza campanhas,
   ad sets, ads e investimento real do Meta Ads para dentro da Rentabilidade
   (`/painel/financeiro/rentabilidade` → aba Marketing & Aquisição). Só
   leitura (`ads_read`) — não cria, edita nem pausa campanhas.
2. **Conversions API (CAPI)** (seção 14) — envia eventos de conversão (lead
   captado, agendamento confirmado) do servidor para a Meta, para melhorar a
   otimização dos próprios anúncios. Só escrita de eventos — não lê nada.

## 1. Pré-requisitos

- Uma conta de anúncios Meta (`act_...`) já ativa, associada a um Business
  Manager.
- Um App no [Meta for Developers](https://developers.facebook.com/) com o
  produto **Marketing API** adicionado.
- Um token de acesso de **usuário do sistema** (system user) do Business
  Manager, com a permissão `ads_read` concedida sobre a conta de anúncios.
  Prefira um system user a um token de usuário pessoal — não expira ao
  trocar de funcionário/sessão.

## 2. App

1. Crie (ou reutilize) um App em developers.facebook.com.
2. Adicione o produto **Marketing API**.
3. Em Configurações do Business Manager → Usuários do sistema, crie um
   usuário do sistema e gere um token de acesso para ele, com o app acima.

## 3. Conta de anúncios

Associe o usuário do sistema à conta de anúncios (`act_{id}`) que você quer
sincronizar, com papel de pelo menos "Analista" (leitura de relatórios).

## 4. Permissões

Princípio: **least privilege** (Épico 05).

- `ads_read` — obrigatório. É o mínimo para ler campanhas/insights.
- `business_management` — só se for necessário descobrir contas dentro do
  Business Manager programaticamente; não é usado por esta integração hoje
  (a conta é configurada manualmente via `META_AD_ACCOUNT_ID`).
- **Nunca** solicite `ads_management` — esta integração não cria, edita nem
  pausa nada; pedir essa permissão violaria o princípio de menor privilégio
  sem nenhum ganho funcional.

## 5. Variáveis de ambiente

Copie de `.env.example` para `.env` (nunca commitar valores reais):

```
META_APP_ID=
META_APP_SECRET=
META_ACCESS_TOKEN=
META_AD_ACCOUNT_ID=
META_BUSINESS_ID=
META_GRAPH_VERSION=
```

- `META_ACCESS_TOKEN` e `META_AD_ACCOUNT_ID` (sem ou com o prefixo `act_`,
  tanto faz — é normalizado) são **obrigatórios**; sem eles a integração
  fica em `CONFIGURATION_ERROR` em vez de quebrar a aplicação.
- `META_APP_ID`/`META_APP_SECRET` são opcionais — só melhoram diagnósticos
  futuros de token (não são usados para nenhuma chamada hoje).
- `META_GRAPH_VERSION` é opcional; se vazio, usa a versão padrão
  centralizada em `src/lib/integracoes/meta-config.ts` (única linha do
  código onde a versão é hardcoded — nunca duplique em outro arquivo).
  Confira a versão vigente em
  developers.facebook.com/docs/graph-api/guides/versioning antes de
  atualizar o padrão.

Essas variáveis **nunca** devem:

- ser expostas ao frontend (não usam o prefixo `NEXT_PUBLIC_`, e o módulo
  que as lê nunca é importado por um componente `"use client"`);
- aparecer em logs (os logs estruturados do sync — `META_SYNC_*` — só
  registram contadores e códigos de status, nunca o token);
- ser persistidas no banco (ficam só no ambiente do servidor, diferente do
  Google Agenda, que guarda credenciais OAuth em `Setting`).

## 6. Como testar

Com as variáveis configuradas e o servidor rodando:

```
GET /api/painel/integracoes/meta/health   (sessão ADMIN)
```

Deve devolver `{"status":"CONNECTED","account":{...}}`. Qualquer outro
`status` indica o que está errado (ver seção Troubleshooting).

## 7. Health check

Estados possíveis (nunca devolve o token):

| Status                | Significado                                                        |
| --------------------- | ------------------------------------------------------------------ |
| `CONNECTED`           | Token válido, conta acessível.                                     |
| `INVALID_TOKEN`       | Token ausente/malformado/revogado.                                 |
| `TOKEN_EXPIRED`       | Token existia mas expirou.                                         |
| `MISSING_PERMISSION`  | Token válido, sem `ads_read` na conta.                             |
| `ACCOUNT_NOT_FOUND`   | `META_AD_ACCOUNT_ID` não existe ou não é acessível por este token. |
| `RATE_LIMITED`        | Meta limitou as requisições — tente novamente mais tarde.          |
| `CONFIGURATION_ERROR` | Variáveis de ambiente ausentes.                                    |
| `UNKNOWN_ERROR`       | Erro não classificado — ver `message` para detalhe.                |

Também aparece como card em **Configurações → Integrações → Meta Ads**.

## 8. Sincronização manual

Botão "Sincronizar agora" em Configurações (ou `POST
/api/painel/integracoes/meta/sync`, sessão ADMIN). Roda dentro da própria
requisição — para uma única conta de anúncios de um escritório deste porte
isso conclui em segundos.

## 9. Sincronização automática

**Não existe agendamento automático embutido nesta versão** (não há
infraestrutura de job/queue no projeto, e criar uma só para isto seria
desproporcional — Épico 47). A função `runMetaAdsSync()`
(`src/lib/marketing/meta-sync.ts`) é pura o bastante para ser chamada por
qualquer mecanismo externo de agendamento (cron do sistema operacional,
cron do orquestrador de containers, etc.) fazendo um `POST` autenticado em
`/api/painel/integracoes/meta/sync` periodicamente (sugestão: a cada poucas
horas). Ver seção 15 se o volume de dados justificar migrar para um job
real no futuro.

## 10. Troubleshooting

| Sintoma                                                                                         | Causa provável                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CONFIGURATION_ERROR`                                                                           | `.env` sem `META_ACCESS_TOKEN`/`META_AD_ACCOUNT_ID`, ou servidor não reiniciado após editar `.env`.                                                                                       |
| `INVALID_TOKEN`                                                                                 | Token digitado errado, ou revogado no Business Manager.                                                                                                                                   |
| `TOKEN_EXPIRED`                                                                                 | Token de usuário pessoal expirou — troque por um token de usuário do sistema (não expira por sessão).                                                                                     |
| `MISSING_PERMISSION`                                                                            | Usuário do sistema sem `ads_read` atribuído à conta — revise em Business Settings → System Users.                                                                                         |
| `ACCOUNT_NOT_FOUND`                                                                             | `META_AD_ACCOUNT_ID` errado, ou a conta não está associada ao usuário do sistema do token.                                                                                                |
| Campanhas sincronizam mas Clientes/Receita ficam "Sem dados suficientes" na tabela de campanhas | Atribuição por UTM não configurada — ver seção "Lead Attribution" no relatório de implementação; adicione `utm_campaign` igual ao ID ou nome da campanha nos links de destino do anúncio. |
| Números não batem exatamente com o Meta Ads Manager                                             | Esperado — ver seção 62 do relatório de implementação ("não prometer paridade absoluta"): atribuição e janelas de conversão diferem entre a Meta e o CRM.                                 |

## 11. Rate limit

A Meta pode devolver erro de limite de requisições (`RATE_LIMITED`). A
integração já trata isso com retry + backoff exponencial (até 3 tentativas)
e, se persistir, registra o resultado em `MarketingSyncLog` sem apagar
nenhum dado já sincronizado — a última sincronização válida continua
disponível para a Rentabilidade consultar.

## 12. Renovação/substituição do token

Tokens de usuário do sistema não expiram por padrão, mas podem ser
revogados manualmente ou expirar se configurados com prazo. Para trocar:

1. Gere um novo token no Business Manager (mesmo usuário do sistema ou um
   novo).
2. Atualize `META_ACCESS_TOKEN` no `.env`/secrets do ambiente.
3. Reinicie o servidor (variáveis de ambiente são lidas na inicialização).
4. Confirme via `GET /api/painel/integracoes/meta/health` → `CONNECTED`.

## 13. Como adicionar outra conta

Esta versão sincroniza **uma única conta de anúncios** (`META_AD_ACCOUNT_ID`).
Para múltiplas contas seria necessário: (a) mover a config de env var para
uma lista, (b) rodar `runMetaAdsSync` uma vez por conta, (c) considerar se o
health check/UI devem exibir uma conta por vez ou uma lista — nenhuma dessas
mudanças foi implementada nesta versão (fora de escopo; o escritório opera
uma conta só hoje).

## 14. Conversions API (CAPI)

Envia dois eventos, sempre com PII (e-mail/telefone/nome) **criptografada em
SHA-256 antes de sair do servidor** — nunca em texto puro:

- **`Lead`** — quando um novo lead é criado no CRM (`src/lib/crm/lead-repository.ts`,
  `ingestLead`).
- **`Schedule`** — quando um lead vira agendamento confirmado (`linkLeadConversion`,
  chamado por `POST /api/website/booking`).

### Pré-requisitos e variáveis

Token **separado** do `META_ACCESS_TOKEN` da Marketing API — gerado em
**Events Manager → Fonte de dados → [seu Pixel] → Configurações →
Conversions API → Gerar token de acesso**.

```
META_CAPI_ACCESS_TOKEN=
META_CAPI_TEST_EVENT_CODE=   # opcional, só para teste
```

O Pixel ID usa `NEXT_PUBLIC_FB_PIXEL_ID` (já existe, já é público — não
duplicar como variável nova). `META_GRAPH_VERSION` é reaproveitado da
Marketing API (mesma versão do Graph API, um só lugar centraliza).

### Consentimento (LGPD)

Gate **específico** — nem o consentimento geral de LGPD (`Lead.consent`) nem
o de analytics liberam CAPI. Só dispara quando `Lead.marketingConsent` está
`true`, a MESMA categoria de cookies ("marketing") que já libera o Pixel do
navegador hoje (`ConditionalScripts.tsx`). Reflete o estado ATUAL: se o
visitante revogar o consentimento depois, o próximo sync já para de enviar
eventos para aquele lead. Leads marcados como bot (`isBot`) nunca disparam
CAPI, mesmo com consentimento — enviar tráfego de bot como "conversão"
prejudicaria a otimização dos próprios anúncios do escritório.

### Qualidade de match

Além do e-mail/telefone hasheados, os cookies `_fbc`/`_fbp` (gravados pelo
próprio Pixel do Meta quando carrega) são lidos direto do navegador e
enviados junto — melhoram a taxa de correspondência da Meta. Ausentes quando
o Pixel nunca carregou (sem consentimento de marketing) — degrada
graciosamente, o evento ainda é enviado só com e-mail/telefone.

### Deduplicação

**Não implementada de propósito.** O Pixel do navegador hoje só dispara
`PageView` (`ConditionalScripts.tsx`) — nenhum evento em comum com o que a
CAPI envia (`Lead`/`Schedule`), então não há risco de contar a mesma
conversão duas vezes. Cada evento ainda carrega um `event_id` determinístico
(`lead-{id}`/`lead-converted-{id}`), como a Meta recomenda, para o dia em que
isso mudar (ex.: se um `fbq('track','Lead')` for adicionado ao formulário no
futuro).

### Como testar

1. Preencha `META_CAPI_TEST_EVENT_CODE` com o código mostrado em Events
   Manager → Test Events.
2. Gere um lead novo no site (com consentimento de marketing aceito no
   banner de cookies).
3. O evento aparece em tempo real no painel de Test Events — confira que
   `em`/`ph` aparecem como hash, nunca em texto puro.
4. **Remova `META_CAPI_TEST_EVENT_CODE` antes de ir para produção** — com
   ele preenchido, os eventos NÃO contam para otimização real dos anúncios.

### Erros

Fire-and-forget: uma falha na CAPI (rede, token inválido, payload rejeitado)
nunca derruba a criação do lead nem a confirmação do agendamento — só fica
registrada em log estruturado (`META_CAPI_EVENT_FAILED`, sem o token) para
depuração manual. Não há um histórico persistido por evento (diferente do
`MarketingSyncLog` da Marketing API) — o volume e a natureza fire-and-forget
não justificaram isso nesta versão.

---

## Arquitetura (referência rápida)

```
Meta Graph API
   ↓
src/lib/integracoes/meta.ts        (HTTP cru: paginação, retry, classificação de erro)
   ↓
src/lib/marketing/meta-mapper.ts   (normalização: *Raw → Normalized*)
   ↓
src/lib/marketing/meta-sync.ts     (orquestração: upsert idempotente + MarketingSyncLog)
   ↓
PostgreSQL (MarketingAdAccount/Campaign/AdSet/Ad/CampaignInsight)
   ↓
src/lib/rentabilidade/repository.ts (Rentabilidade só lê o Postgres — nunca a Meta diretamente)
```

`src/lib/marketing/advertising-provider.ts` define a interface
`AdvertisingProvider` implementada por `meta-provider.ts` — um futuro
`GoogleAdsProvider` real (stub em `google-ads-provider.ts`) se encaixa sem
mudar a Rentabilidade.

## Fora de escopo desta versão

- Integração real Google Ads (P2 — estrutura pronta via `AdvertisingProvider`, sem credenciais).
- Meta Lead Ads / Instant Forms + webhook (condicionado a confirmação do
  escritório sobre uso; não implementado).
- Atribuição de receita por campanha 100% garantida — depende de
  `utm_campaign` nos links de destino dos anúncios (ver seção 10).
- Múltiplas contas de anúncios simultâneas (seção 13).
- CAPI: deduplicação com Pixel do navegador (não necessária hoje — seção 14).
- CAPI: outros eventos além de Lead/Schedule (ex.: clique no WhatsApp como
  "Contact") — os dois implementados cobrem o funil principal do escritório;
  mais granularidade fica para uma próxima rodada se fizer sentido.
- CAPI: histórico persistido por evento enviado (fire-and-forget só com log,
  sem tabela — volume não justificou nesta versão).
