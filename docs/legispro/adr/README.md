# ADR — Architecture Decision Records do LegisPro

Registro leve de decisões de arquitetura com consequência real (difíceis/caras de reverter, ou que resolvem um debate recorrente). Não é um registro de toda decisão de código — só as que vale a pena explicar para quem chegar depois e perguntar "por que foi feito assim?".

Formato: **Status** (Proposto/Aceito/Substituído por ADR-XXXX), **Contexto** (o problema, sem a solução ainda), **Decisão** (o que foi decidido, direto), **Consequências** (o que isso custa/ganha, incluindo o que foi abandonado).

Criado nesta fase (CONS-14, consolidação OSS-CONSOLIDATION-01, 09/09/2026) — sistema novo, numeração começa em `0001`.

## Índice

| ADR                                                  | Título                                                                               | Status   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------ | -------- |
| [0001](./ADR-0001-ui-ux-pro-max-devtool-strategy.md) | UI UX Pro Max — estratégia de dev tool (reprodutível, não vendorizado)               | Aceito   |
| [0002](./ADR-0002-totp-key-separation.md)            | TOTP — chave de criptografia dedicada, separada de JWT_SECRET                        | Aceito   |
| [0003](./ADR-0003-focus-vs-dashboard.md)             | Focus vs. Dashboard — telas com objetivo distinto, nomes distintos                   | Aceito   |
| [0004](./ADR-0004-productivity-action-registry.md)   | Action Registry — catálogo único de ações para Command Palette/Quick Actions/atalhos | Aceito   |
| [0005](./ADR-0005-universal-search-architecture.md)  | Universal Search — PostgreSQL como fonte, Fuse.js só como refinamento local          | Aceito   |
| [0006](./ADR-0006-oss-licensing-policy.md)           | Política de licenciamento OSS do LegisPro                                            | Aceito   |
| [0009](./ADR-0009-redis-cache-e-filas.md)            | Redis (Valkey) para rate limit, presença e cache; fila decidida na Fase 7            | Proposto |
