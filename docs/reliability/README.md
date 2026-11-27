# LegisPro Reliability & Security

Projeto interno de melhoria contínua do LegisPro. Cobre estabilidade, segurança, escalabilidade, bugs e prevenção de falhas.

**Meta operacional:** 100 usuários simultâneos no painel, com teste de pico de 150. Hoje essa capacidade **não está comprovada**: nenhum teste de carga foi executado. Ver [PERFORMANCE.md](./PERFORMANCE.md).

Início: 26/11/2026. Linha de base: commit `a16a37f` (branch `feat/capacidade-painel`) mais o working tree da mesma data.

## Documentos

| Arquivo                            | Para que serve                                                                                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ROADMAP.md](./ROADMAP.md)         | Fases, critérios de conclusão e trilha de progresso (o que já foi auditado)                                                                                                       |
| [AUDIT.md](./AUDIT.md)             | Mapa de módulos, metodologia, cobertura e lacunas da auditoria                                                                                                                    |
| [BUGS.md](./BUGS.md)               | Backlog de bugs, integridade de dados (`BUG-`, `DB-`) e operação (`OPS-`)                                                                                                         |
| [SECURITY.md](./SECURITY.md)       | Controles existentes e vulnerabilidades (`SEC-`), **sem** passo de exploração                                                                                                     |
| [PERFORMANCE.md](./PERFORMANCE.md) | Métricas, gargalos (`PERF-`) e plano de carga 25/50/100/150                                                                                                                       |
| [REDIS.md](./REDIS.md)             | Arquitetura, dimensionamento e configuração do Redis                                                                                                                              |
| [TESTING.md](./TESTING.md)         | Estratégia de testes (unitário, integração, regressão, carga, segurança)                                                                                                          |
| [RUNBOOK.md](./RUNBOOK.md)         | Procedimentos de incidente e recuperação                                                                                                                                          |
| [CHANGELOG.md](./CHANGELOG.md)     | Melhorias realizadas, por fase                                                                                                                                                    |
| `private/`                         | Registro **privado** de vulnerabilidades, com reprodução. Fica fora do Git e do Docker (`.gitignore` e `.dockerignore`), só nesta máquina, e o backup é responsabilidade do dono. |

Decisão de arquitetura relacionada: [ADR-0009 — Redis para cache, rate limit e presença; filas depois](../legispro/adr/ADR-0009-redis-cache-e-filas.md).

## Ferramentas

Aprovadas pelo dono do projeto em 26/11/2026. Regra geral: rodar localmente ou na rede interna, sem enviar código ou dados para fora, e sem dependência redundante.

**Licenças AGPL (k6, Grafana):** usadas só como ferramentas ou serviços separados, internos e sem modificação, nunca incorporadas ao produto. A política (ADR-0006) exige revisão explícita para AGPL; a aprovação do dono em 26/11/2026 fica registrada aqui como essa revisão.

| Ferramenta               | Status                                        | Versão / licença                                                                                                                                                                                                                                  | Configuração                                                                                                                     | Recursos                                                                                        | Testes executados                                                                                | Problemas                                                                                          | Próxima etapa                                            |
| ------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| **Vitest**               | **Em uso**                                    | 2.1.9 / MIT                                                                                                                                                                                                                                       | `vitest.config.ts`; trava de integração (`TEST_DATABASE_URL` `_test`/`_ci`); testes simulam proxy `LEGISPRO_TRUSTED_PROXY=xff:1` | Local e CI                                                                                      | 27/11: suíte completa com integração → **336 arquivos, 4744 testes, 0 falhas**                   | Suítes que dependem de seed/`TZ=UTC` (OPS-010)                                                     | Fase 11 (integração no CI)                               |
| **Prisma + EXPLAIN**     | Parcial (Prisma em uso; EXPLAIN não iniciado) | CLI 6.19.3, client 6.16.3 / Apache-2.0                                                                                                                                                                                                            | Pool 25, `pool_timeout=20`; slow-query acima de 1 s                                                                              | —                                                                                               | Migrations aplicadas no banco paralelo (local)                                                   | CLI e client em versões diferentes no `node_modules` (verificar o lock na Fase 8)                  | Fase 8                                                   |
| **Semgrep**              | **Em uso local** (Fase 4, varredura inicial)  | CE 1.153.1, imagem `semgrep/semgrep@sha256:50b839b5…ac336c` / engine LGPL-2.1; regras do registry sob a licença de regras da Semgrep (uso interno)                                                                                                | `scripts/reliability/scan-semgrep.sh` (Docker, `--metrics=off`, sem login); regras próprias em `.semgrep/legispro.yml`           | ~3 min, só na máquina de dev                                                                    | 231 regras, 1010 arquivos, 72 achados (triagem em SECURITY.md)                                   | Muitos falsos positivos na regra heurística de usuário; 2 `.tsx` não analisados por erro de parser | Afinar regras; levar ao CI como não bloqueante (Fase 11) |
| **Trivy**                | **Em uso local** (Fase 5, varredura inicial)  | 0.76.2, imagem `aquasec/trivy@sha256:8f6bb947…68fb` / Apache-2.0. Posterior ao comprometimento de mar/2026 (v0.69.4–0.69.6); binário da imagem conferido contra o tarball da release, cujos checksums têm assinatura Sigstore do workflow oficial | `scripts/reliability/scan-trivy.sh` (`fs` com deps, segredos e config; `image` opcional); cache em volume Docker                 | ~5 min por varredura                                                                            | `fs`: 29 vulnerabilidades, 0 segredos, 1 config. `image node:22-alpine`: 10 HIGH no npm embutido | Imagem final do app não construída localmente (só a base)                                          | Varrer a imagem final no CI (Fase 11)                    |
| **Valkey**               | **Preparado** (Fase 6 não iniciada)           | 8.1.12, `valkey/valkey@sha256:9971099a…cfc3fc` (tag `8-alpine`) / BSD-3; cliente `ioredis` 6.1.0 / MIT (não instalado)                                                                                                                            | Ver REDIS.md → "Plano de execução da Fase 6"                                                                                     | ≤ 192 MB de RAM                                                                                 | —                                                                                                | —                                                                                                  | Fase 6                                                   |
| **BullMQ ou pg-boss**    | Comparação preliminar (REDIS.md)              | MIT / MIT                                                                                                                                                                                                                                         | Só uma das duas; fila separada do cache                                                                                          | pg-boss: 1–2 conexões do Postgres; BullMQ: +192 MB                                              | —                                                                                                | —                                                                                                  | Fase 7                                                   |
| **Grafana + Prometheus** | Não iniciado                                  | AGPLv3 / Apache-2.0                                                                                                                                                                                                                               | Só rede interna, acesso por túnel SSH                                                                                            | A medir na Fase 9 (estimativa: 300–500 MB de RAM e alguns GB de disco para 15 dias de retenção) | —                                                                                                | —                                                                                                  | Fase 9                                                   |
| **k6**                   | Planejado (PERFORMANCE.md)                    | AGPLv3 (ferramenta, via Docker)                                                                                                                                                                                                                   | Ambiente isolado, dados sintéticos                                                                                               | Máquina de dev                                                                                  | —                                                                                                | —                                                                                                  | Fase 10                                                  |

## Convenções

### Identificadores

| Prefixo    | Tipo                                        | Onde fica                           |
| ---------- | ------------------------------------------- | ----------------------------------- |
| `BUG-nnn`  | Bug de lógica, integridade ou concorrência  | BUGS.md                             |
| `DB-nnn`   | Banco, schema, migrations, retenção         | BUGS.md                             |
| `OPS-nnn`  | Operação, observabilidade, deploy, backup   | BUGS.md                             |
| `SEC-nnn`  | Vulnerabilidade ou fragilidade de segurança | SECURITY.md (detalhe em `private/`) |
| `PERF-nnn` | Desempenho e escalabilidade                 | PERFORMANCE.md                      |

IDs nunca são reaproveitados. Um item descartado muda de status e fica no arquivo.

### Campos obrigatórios de cada item

ID · Módulo · Categoria · Severidade · Evidência (arquivo:linha) · Impacto · Status · Correção proposta · Esforço · Critério de validação.

### Severidade

| Nível  | Significado                                                     |
| ------ | --------------------------------------------------------------- |
| **P0** | Falha crítica de segurança, perda de dados ou indisponibilidade |
| **P1** | Bug grave, vulnerabilidade relevante ou falha operacional       |
| **P2** | Problema de desempenho, experiência ou manutenção               |
| **P3** | Melhoria técnica ou evolução futura                             |

### Confiança: hipótese não é bug

- **Confirmado:** o código foi lido e prova o comportamento. A evidência aponta o trecho.
- **Hipótese:** depende de dado de produção, configuração externa (proxy, VPS) ou carga para se confirmar. Fica com status `Hipótese` até a verificação, e só vira bug com evidência nova.

### Status

`Aberto` → `Em andamento` → `Corrigido` (código e teste prontos, aguardando revisão ou deploy) → `Validado` (critério de validação cumprido no ambiente-alvo). Também existem `Hipótese`, `Descartado` (com motivo) e `Aceito` (risco aceito conscientemente, com motivo e data).

### Esforço

| Sigla | Duração                                  |
| ----- | ---------------------------------------- |
| P     | até 2 h                                  |
| M     | até 1 dia                                |
| G     | 2 a 3 dias                               |
| GG    | mais de 3 dias; quebrar antes de começar |

## Regras de trabalho

- O código real é a fonte da verdade. Toda evidência cita `arquivo:linha` na linha de base acima; as linhas podem andar com commits futuros.
- Uma fase por vez, cada uma com aprovação própria. Não corrigir tudo ao mesmo tempo.
- Ordem de prioridade: segurança, depois integridade dos dados, depois estabilidade operacional.
- Toda correção vem com teste de regressão, quando aplicável.
- Nada de teste de carga ou de segurança em produção. Nada de dado real em teste.
- Nada de commit, push, merge ou deploy sem autorização explícita.
- Nunca registrar segredos, nem aqui nem em `private/`. Só o local onde o segredo está (`arquivo:linha`).
- Depois de duas falhas repetidas sem evidência nova, parar e reportar.
