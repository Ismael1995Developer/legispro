# Monitoramento jurídico (SIJ) — projeto prioritário

**Objetivo:** que cada funcionalidade de monitoramento anunciada pelo LegisPro tenha evidência real de funcionamento, aproveitando tudo o que a API do SIJ autoriza, e nada que ela não ofereça.

**Início:** 27/11/2026. O projeto Reliability & Security está **pausado** (ponto de parada em [`docs/reliability/ROADMAP.md`](../reliability/ROADMAP.md)).

## Estado atual, em uma frase

O SIJ entrega **comunicações do Diário** (intimações, citações, distribuições) das OABs cadastradas na conta SIJ do token. **Não** entrega capa de processo, partes, movimentações, documentos, webhooks, gestão de OAB nem acesso a sigilosos. O LegisPro já consome isso bem (caixa de publicações, vínculo por CNJ, sugestões, valores e audiências a conferir). Parte do que se quer vender, porém, **não tem fonte na API atual**.

## Documentos

| Arquivo                                                            | Conteúdo                                                                   |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| [SIJ-API-MATRIX.md](./SIJ-API-MATRIX.md)                           | O que a API oferece, o que a integração usa, o que falta e os bugs (MJ-\*) |
| [DATA-MAPPING.md](./DATA-MAPPING.md)                               | Campo da API → coluna do banco → uso                                       |
| [COBERTURA-DADOS.md](./COBERTURA-DADOS.md)                         | Do fornecedor à tela: recebido, gravado, exibido; audiências a confirmar   |
| [BUSINESS-RULES.md](./BUSINESS-RULES.md)                           | Planos, módulos, limites e vagas (fonte: LeadForge)                        |
| [ONBOARDING.md](./ONBOARDING.md)                                   | Fluxo atual e proposto                                                     |
| [ROADMAP.md](./ROADMAP.md)                                         | Plano priorizado e critérios de aceitação                                  |
| [RUNBOOK-A1.md](./RUNBOOK-A1.md)                                   | Virada e rollback da ingestão central (A1/A2)                              |
| [PROVIDERS.md](./PROVIDERS.md)                                     | Matriz de provedores (dados, custo, uso comercial, LGPD, status)           |
| [PROVIDER-HUB.md](./PROVIDER-HUB.md)                               | Arquitetura mínima proposta para vários provedores                         |
| [LEADFORGE-CONTRACT.md](./LEADFORGE-CONTRACT.md)                   | Contrato v1 da ativação, retroativo, suspensão e cancelamento              |
| [SIJ-FIELD-VALIDATION.md](./SIJ-FIELD-VALIDATION.md)               | Plano de validação dos campos novos do SIJ                                 |
| [TESTING.md](./TESTING.md)                                         | Testes simulados × reais e evidências                                      |
| [CHANGELOG.md](./CHANGELOG.md)                                     | Alterações                                                                 |
| [`sij-openapi-2.0.snapshot.json`](./sij-openapi-2.0.snapshot.json) | Cópia do OpenAPI público em 27/11/2026                                     |

## Perguntas para o fornecedor do SIJ (bloqueiam promessas comerciais)

1. Existe API para **cadastrar/remover OAB** monitorada? E para **monitorar processo por CNJ**?
2. Existe endpoint de **processo** (capa: comarca, assuntos, distribuição, situação, valor da causa, partes, advogados), **movimentações**, **audiências** ou **documentos**?
3. **Webhook** ou outro mecanismo de push? Se sim, com assinatura e retentativas?
4. **Modelo de cobrança:** por OAB monitorada, por comunicação, por chamada? Há franquia e limite de requisições?
5. **Multi-escritório:** a LeadForge pode ter **um token por escritório cliente** (sub-contas), em vez de todas as OABs numa conta só (MJ-002)?
6. **Sigilosos:** existe algum acesso autorizado (certificado digital, credencial do advogado) ou o conteúdo é sempre só "Processo sigiloso"?
7. **Cobertura:** quais tribunais e diários entram, e com que atraso?
8. Por que `partes`/`destinatarios` vêm vazios? Há previsão de preenchê-los?
