# Testes — monitoramento jurídico

## Regras

- **Simulado × real, sempre separados:**
  - simulados usam o cliente com `fetch` falso e fixtures sintéticas, e rodam no CI;
  - reais exigem o token da plataforma, autorização explícita do dono (podem gerar consumo pago) e rodam só na janela combinada, registrando data, quantidade de chamadas e resultado aqui.
- **Banco:** só `TEST_DATABASE_URL` local `_test`/`_ci` (trava em `src/lib/test-support/database-guard.ts`).
- **Dados:** CNJs, OABs e nomes sintéticos. Nunca consultar processo de terceiros sem autorização.
- Cada correção começa com um teste que **falha** antes dela.

## Testes que já existem (simulados)

`src/lib/sij/client.test.ts`, `src/lib/sij/status.test.ts`, `src/lib/publicacoes/*.test.ts` (classificação, valores, audiência, prefill, notificação ao responsável, janela, BUG-005) e `src/lib/publicacoes/sij-tenant.integration.test.ts` (isolamento entre escritórios, banco `_test`).

Audiências a confirmar (02/12/2026):

- `src/lib/publicacoes/hearing-candidates.integration.test.ts` (5, banco `_test`, sem fornecedor). Cobre:
  - sugestão com fonte, trecho e tipo, sem criar audiência ou prazo;
  - categoria diferente de `AUDIENCIA`;
  - data passada, sem processo, tratada, descartada, sigilosa e sem pista;
  - mesmo dia já registrado, duplicata entre comunicações, aviso de redesignação;
  - isolamento entre escritórios e escopo do processo e das audiências;
  - confirmação com origem, 409 na segunda vez, recusa de comunicação de outro processo ou escritório;
  - cadastro manual sem mudança.
- `src/lib/publicacoes/hearing-hint.test.ts` e `hearing-candidate-link.test.ts`: extração (tipo, trecho, data impossível) e ida e volta do link de pré-preenchimento.
- `src/app/api/painel/publicacoes/audiencias/route.test.ts`: permissões e escopo da rota.

Etapa 3C, notificações jurídicas (A5, 02/12/2026):

- `src/lib/notificacoes/juridicas.integration.test.ts` (14, banco `_test`, sem fornecedor). Cobre:
  - publicação nova só para o responsável, sem texto e sem lembrete;
  - reprocessar não duplica, e comunicações iguais em origens diferentes avisam duas vezes;
  - concorrência no aviso, na ingestão e na descoberta;
  - retroativo e comunicação antiga sem aviso;
  - A4 ao vivo, ignorar e restaurar sem aviso novo, e a varredura da lista sem aviso;
  - sigilo;
  - preferências por pessoa;
  - isolamento entre escritórios e pessoas;
  - permissão revogada e processo reatribuído;
  - leitura persistente;
  - monitoramento ativado e falha, sem prazo e sem urgência;
  - falha do aviso sem derrubar a ingestão.
- `src/app/api/painel/notificacoes/route.test.ts` (14): sessão, administrador e não administrador, LeadForge fora do ar, preferências e modo suporte.
- `src/lib/publicacoes/notify-responsible.test.ts` (7): o aviso da Feature-058.8 agora vai para a Central.
- `src/lib/notificacoes/juridicas.static.test.ts`: nenhum envio externo, fornecedor, IA, prazo ou urgência.
- **Regressão da Feature-064:** `src/lib/comunicacao/*.test.ts`, sem mudança.

Fluxo comercial do SIJ (27/11/2026):

- `src/lib/sij/activation-unit.test.ts` (15, rodando). Inclui o canal estruturado, a reserva só em 404/501 com o canal fixo, o e-mail só de fonte autenticada, 5xx sem reserva, a desativação e o motivo de desativação:
  - limites da LeadForge;
  - janela e fatias do retroativo;
  - chamado (conteúdo sem dado jurídico, idempotência, backoff, ponte ausente);
  - textos da tela.
- `src/lib/sij/activation-routes.test.ts` (10, rodando; inclui `register` e os filtros de reconciliação):
  - ponte v1: segredo, `Idempotency-Key`, confirmação explícita, pagamento duplicado, ações e erros;
  - Basic sem SIJ (403 com oferta);
  - onboarding com retroativo desmarcado por padrão.
- `src/lib/sij/activation.integration.test.ts` (11, banco `_test`; **executado em 28/11/2026: 11 de 11**). Inclui cadastro no fornecedor → ativação → assinatura cancelada → um pedido de desativação → confirmação. Cobre:
  - Basic sem SIJ e Basic com adicional;
  - pedido e pagamento duplicados, e cliques simultâneos;
  - OAB adicional e Plus com 2 vagas;
  - ponte fora do ar e recuperação;
  - confirmação administrativa;
  - retroativo gratuito (fatias, checkpoint, sem aviso, só para quem pediu) e pago (pagamento repetido);
  - cancelamento, falha e suspensão;
  - isolamento entre escritórios;
  - comando idempotente.

  **Executado em 28/11/2026** no `legispro_test`. Passaram: A2.2 (5 de 5), fluxo comercial (11 de 11) e ingestão central (13 de 13).

- **Limites de usuários:** cobertos pelos testes de cota que já existem (`quotas.integration.test.ts`, `users/repository.test.ts`), sem mudança.

Bloco A2.2 (27/11/2026):

- `src/lib/sij/monitored-oab-djen.integration.test.ts` (`_test`). Cobre:
  - MJ-004 com `OFFICE_OAB` definida;
  - limite do DJEN com cliques simultâneos;
  - espelho em `Setting`;
  - rota antiga gravando na OAB unificada;
  - remoção protegida com SIJ pedido;
  - isolamento entre escritórios;
  - escritório antes do backfill.
- `src/lib/djen/mj-004.test.ts`: feito antes da correção; falhou e depois passou.
- `src/components/painel/oabs-monitoradas-card.test.ts`: só o status ACTIVE se chama "monitorada"; campos rotulados.
- `src/components/landing/landing-claims.test.ts` (release): a landing não promete movimentações.

Bloco A1/A2 (27/11/2026):

- `src/lib/sij/central-sync.integration.test.ts` (banco `_test`, SIJ simulado no `fetch`). Cobre:
  - linha de base: 3 leituras antes, 1 depois;
  - distribuição só para OAB ACTIVE;
  - item sem OAB e OAB desconhecida;
  - escritório suspenso, bloqueado, pausado ou rebaixado para Basic;
  - Basic com adicional e Plus;
  - sem elegível, 0 chamadas;
  - paginação e checkpoint;
  - falha no meio, com recuperação sem duplicar;
  - concorrência;
  - escritório ocupado (PENDING → entregue sem reler);
  - conflito de OAB em dois escritórios e aprovação explícita;
  - ativação posterior sem chamada;
  - sigiloso;
  - regras e isolamento da OAB;
  - backfill.
- `src/lib/sij/central-routes.test.ts` cobre:
  - a flag no cron e no botão;
  - resposta sem identificador de escritório;
  - ponte da plataforma: segredo, corpo, e redistribuição só após ativação.
- `src/lib/sij/central-sync.static.test.ts` cobre:
  - nenhuma rota ou tela do escritório toca as tabelas da ingestão;
  - o contador de chamadas inclui as retentativas.

## Evidências reais registradas

| Data       | Origem                                   | Chamadas                             | Resultado                                    |
| ---------- | ---------------------------------------- | ------------------------------------ | -------------------------------------------- |
| 10/11/2026 | Fase 0 da integração (projeto de origem) | 14, só leitura                       | Contrato confirmado (SIJ-API-MATRIX, §1)     |
| 27/11/2026 | Auditoria do OpenAPI público             | 0 ao SIJ (só a documentação pública) | Um endpoint; esquema do item não documentado |
| 27/11/2026 | Bloco A1/A2 em dev                       | 0 ao SIJ (tudo simulado)             | 24 testes novos verdes; mutação detectada    |

## A cobrir (Etapa 11), por bloco do ROADMAP

| Cenário                                                                                                                                           | Tipo                    | Bloco |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ----- |
| **Feito:** sync único distribui só para quem tem a OAB; 3 escritórios, 1 chamada                                                                  | Integração              | A1    |
| OAB válida, inválida e repetida; usuário sem OAB; 2 inscrições                                                                                    | Unitário + integração   | A2    |
| **Feito:** CNJ válido/inválido (mod 97); duplicado e simultâneo; preenchimento só com dado real; sigiloso; origem por campo                       | Unitário + integração   | A3    |
| **Feito (A4 ampliado a qualquer comunicação):** CNJ novo gera 1 sugestão; sync repetido e concorrente não duplica; ignorar, restaurar e vincular  | Integração              | A4    |
| **Feito (só a Central, sem canal externo):** aviso único por evento × pessoa; concorrência; sigilo; preferências; revogação; retroativo sem aviso | Integração              | A5    |
| **Feito (503 no meio):** SIJ fora do ar / 401 / 429 / página malformada → sem perda                                                               | Unitário (já parcial)   | A1    |
| Paginação com `hasMore` e teto                                                                                                                    | Unitário (já existe)    | —     |
| Fluxos de compra, upgrade/downgrade, pagamento duplicado, onboarding retomado                                                                     | Playwright + integração | B     |
