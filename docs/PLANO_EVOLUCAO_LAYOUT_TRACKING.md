# Plano de Evolucao - Layout e Tracking

## Objetivo

Garantir que os componentes globais carregados no `layout` operem com estabilidade em producao (VPS), sem regressao de performance, sem vazamento de listeners e com trilha de evolucao para escalabilidade.

## Escopo do trecho do layout

Componentes analisados no `body`:

- `CriticalCSS`
- `ResourcePreloader`
- `PerformanceOptimizer`
- `PerformanceMonitor`
- `GoogleAnalyticsClient`
- `GoogleBusinessProfile`
- `OrganizationSchema`
- `ConditionalScripts`
- `ConditionalLayout`
- `CookieBanner`
- `VirtualSecretaryClient`
- `PageViewTrackerClient`
- `BehaviorTrackerClient`
- `DebugERPUrl` (somente dev)

## Etapa de curto prazo (aplicada)

### 1) Correcoes de estabilidade e limpeza de recursos

- `src/lib/behavior-tracker/event-tracker.ts`
  - adicionado cleanup completo de listeners (`click` e `beforeunload`);
  - evitado acumulacao de listeners em navegacao SPA;
  - reset do estado interno apos `finalizePageTracking()` para evitar duplicidade.

- `src/hooks/useBehaviorIntelligence.ts`
  - removido polling de rota a cada 100ms;
  - adotado `usePathname()` para reatividade de rota sem intervalo continuo;
  - removidos logs de debug residuais.

- `src/components/PerformanceOptimizer.tsx`
  - cleanup consolidado para `resize`, `IntersectionObserver`, `setTimeout` e `style` injetado;
  - inicializacao protegida contra execucao duplicada no ciclo de vida.

- `src/components/PerformanceMonitor.tsx`
  - validacao de `supportedEntryTypes` antes de observar metricas;
  - `disconnect()` dos `PerformanceObserver` no cleanup;
  - manutencao de captura de erros globais com remocao correta do listener.

- `src/hooks/useCookieConsent.ts`
  - removido log de debug em cada render do hook.

### 2) Hardening para ambiente VPS

- `src/app/api/geolocation/route.ts`
  - runtime fixado em Node;
  - timeout curto para chamadas externas;
  - fallback em dois provedores;
  - fallback local estavel com `status 200`;
  - resposta `no-store` para evitar cache inconsistente.

- `next.config.ts`
  - cache de assets em desenvolvimento alterado para `no-store`;
  - reducao de risco de erro de chunk/HMR (`undefined.call`) em ambiente local.

### 3) Melhorias adicionais (aplicadas sem remover estrutura existente)

- Centralizacao do tracking em instancia global unica:
  - adicionado `BehaviorIntelligenceProvider` no `layout`;
  - `useBehaviorIntelligence` passa a rodar uma unica vez no provider;
  - componentes consumidores migram para `useBehaviorTracking`.

- Integracao do evento de newsletter:
  - captura adicionada no envio de newsletter em `BlogSidebar`;
  - captura opcional adicionada no `ContactForm` quando `marketingConsent` estiver ativo.

- Enriquecimento de eventos de clique (CTA/Link/Button):
  - `trackWhatsApp` e `trackAppointment` passam a receber metadados (`origin`, `label`, `elementType`);
  - armazenamento expandido com historico de eventos (`whatsappEvents` e `schedulingEvents`), mantendo compatibilidade com dados antigos.

## Organizacao de documentacao

- Toda documentacao anterior foi movida para `docs/antiga/`.
- Este arquivo passa a ser a referencia atual do plano.

## Plano de evolucao (proximas etapas)

## Etapa media (arquitetura e manutencao)

- Consolidar consentimento em uma camada unica (context/provider), evitando leituras redundantes de `localStorage` em varios hooks.
- Unificar `useUserBehavior` e `useBehaviorIntelligence` para reduzir sobreposicao de tracking.
- Mover schema complementar atualmente injetado no cliente para render server-side quando aplicavel (SEO tecnico).

## Etapa avancada (escala e observabilidade)

- Criar fila de eventos para sync ERP com retry/backoff e idempotencia.
- Adicionar telemetria de erro e health-check de integracoes externas (email, geolocalizacao, ERP).
- Introduzir feature flags para ativar/desativar trackers sem redeploy.
- Definir contratos versionados para payload de comportamento (ex.: `v1`, `v2`).

## Roadmap sugerido por PR

- PR 1: Estabilidade de tracking global e cleanup de recursos (concluido).
- PR 2: Consolidacao de hooks e padronizacao do fluxo de consentimento.
- PR 3: Observabilidade, fila de integracao ERP e controles de rollout.

## Checklist minimo para producao

- Validar build limpo com `.next` recriado.
- Rodar smoke test das rotas principais e APIs (`/api/geolocation`, `/api/behavior/alert`, `/api/behavior/sync`).
- Confirmar que logs de debug nao aparecem em producao.
- Monitorar memoria/CPU em navegacao SPA (sem crescimento progressivo por listeners).
- Confirmar envio de evento de conversao e classificacao de lead com consentimento.
