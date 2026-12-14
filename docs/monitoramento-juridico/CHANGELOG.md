# Changelog — monitoramento jurídico

## 14/12/2026 — A6.1: contrato de consumo dos provedores (branch, não publicado)

- **Branch** `feat/feature-068-consumo-provedores`, sobre a `main`. Sem merge, sem deploy, sem migration e sem chamada ao fornecedor.
- **Novo:** `GET /api/platform/providers/v1/usage`, para a Gestão SaaS da LeadForge. Só números, datas e códigos.
- **Nunca zero falso:** execução sem contagem sai como parcial ou indisponível, com o motivo.
- **Sem dobra:** o retroativo entra uma vez e a OAB compartilhada é contada por inscrição (`activeDistinct`).
- **Limite conhecido:** com `SIJ_CENTRAL_SYNC` desligada, as chamadas da sincronização antiga não são medidas e aparecem como indisponíveis.

## 02/12/2026 — Identificação de processos: cliente primeiro, CNJ copiável (branch, não publicado)

- Componentes `ProcessIdentity` e `ProcessNumberCopy` (`src/components/painel/identificacao/`, com README e exemplos fictícios).
- Aplicados em publicações, processos identificados, processos, ações, agenda, audiências a confirmar, Dashboard e Central de notificações. Sem cliente vinculado: "Cliente não vinculado"; o cliente nunca é deduzido do texto.
- Notificações: o texto novo não leva o CNJ; a leitura anexa cliente e CNJ em lote, dentro do acesso atual. Sem migration, sem chamada ao fornecedor, cron igual.

## 02/12/2026 — Audiências das comunicações no Dashboard e na Agenda (branch, não publicado)

- **Branch** `fix/audiencias-publicacoes-agenda`, sobre a `main`. Sem merge e sem deploy.
- **Diagnóstico:** a API e a ingestão estavam corretas. A audiência só existe no texto da comunicação e se perdia depois da gravação. Detalhes em [COBERTURA-DADOS.md](./COBERTURA-DADOS.md).
- **Corrigido:**
  - "Registrar audiência" abre o formulário do processo preenchido. O leitor do link não tinha sido trazido do projeto de origem.
  - A indicação de audiência é lida em qualquer categoria. Antes, só em `AUDIENCIA`, e a citada numa comunicação de recurso ou numa notificação comum se perdia.
  - Data impossível (31/02) não é mais sugerida.
- **Novo, "Audiências a confirmar":** no Dashboard (em "Próximas audiências"), na Agenda e na ficha do processo. Cada item traz data, hora, tipo (se escrito), o trecho do texto, a comunicação de origem e o status "aguardando confirmação". Não entra nos números nem no calendário até alguém conferir e salvar.
- **Vínculo:** a audiência confirmada guarda a comunicação de origem (`origin = API`, `sourcePublicationId`, única), entra na Agenda, no Dashboard, no Google Agenda e nos lembretes, e a caixa mostra "Audiência registrada".
- **Sem criação automática** de audiência ou prazo. A triagem da comunicação não muda.
- **RBAC:** ver processos e audiências, no escopo do processo.
- **Sem fornecedor:** nenhuma chamada ao fornecedor e cron sem mudança.
- **Migration aditiva** `20261205130000_hearing_source_publication`: uma coluna nula com índice único e FK `SET NULL`.

## 02/12/2026 — Etapa 3C: notificações jurídicas (A5, branch, não publicado)

- **Branch** `feat/etapa3c-notificacoes`, empilhada sobre a A4 (PR #92). Sem merge e sem deploy.
- **Central de notificações:** a mesma tela e o mesmo sino da Feature-053 passam a mostrar os avisos jurídicos, gravados no LegisPro, ao lado dos da LeadForge. Os da LeadForge (Financeiro e Sistema) continuam só para administrador.
- **Categorias:** Processos, Publicações judiciais, Monitoramento jurídico e Sistema (Financeiro aparece para quem o recebe).
- **Ações:** marcar como lida, marcar todas, arquivar, filtrar por categoria e desligar categorias jurídicas por pessoa.
- **Eventos:**
  - novo processo identificado pela A4 numa ingestão ao vivo;
  - nova publicação de processo cadastrado: substitui o lembrete da Feature-058.8, para não avisar duas vezes;
  - monitoramento ativado;
  - falha relevante: ativação recusada ou busca retroativa interrompida.
- **Movimentação:** não é evento, porque nenhuma fonte contratada a entrega.
- **Sem duplicidade:** chave única (escritório, pessoa, tipo, origem estável) com `ON CONFLICT DO NOTHING`. Retroativo e comunicação com mais de 7 dias não avisam.
- **Acesso:** conferido de novo a cada leitura. Perdeu a permissão ou o processo, o aviso some.
- **Sem envio externo:** nada de e-mail, WhatsApp, SMS ou IA. Nenhuma chamada ao fornecedor e cron sem mudança.
- **Migration aditiva** `20261202120000_legal_notifications`: só as tabelas `LegalNotification` e `LegalNotificationPreference`, novas.
- Detalhes em [DATA-MAPPING.md](./DATA-MAPPING.md#notificações-jurídicas-etapa-3c-a5).

## 01/12/2026 — Etapa 3B: processos identificados (A4, branch, não publicado)

- **Branch** `feat/etapa3b-descoberta-processos`, empilhada sobre a A3 (PR #91). Sem merge e sem deploy.
- **"Processos identificados":** a seção fica em Atualizações processuais e lista os CNJs das comunicações já recebidas que ainda não têm processo. Mostra tribunal, classe, quantidade de comunicações, data de identificação e status.
- **Ações:**
  - revisar e cadastrar, pelo formulário da A3;
  - vincular a processo existente;
  - ignorar, de forma persistente;
  - restaurar.
- **Descoberta:** idempotente, em lotes limitados e sem duplicar sob concorrência. Só usa o banco do próprio escritório.
- **Migration aditiva** `20261201180000_process_discovery`: só a tabela `ProcessDiscovery`, nova.
- Detalhes em [DATA-MAPPING.md](./DATA-MAPPING.md#processos-identificados-etapa-3b-a4).

## 01/12/2026 — Etapa 3A: cadastro de processo pelo CNJ (A3, branch, não publicado)

- **Branch** `feat/etapa3a-cadastro-cnj`, sem merge e sem deploy.
- **Validação:** dígito verificador do CNJ (módulo 97) e duplicidade por escritório e CNJ, com trava contra cadastro simultâneo. Valem no cadastro, na edição e no protocolo.
- **Busca no formulário de processo:** preenche tribunal, órgão julgador, classe e UF a partir das comunicações já recebidas e do próprio número. Área e valor da causa só com confirmação. Campo digitado não é sobrescrito.
- **Origem por campo** (`Process.fieldSources`), conferida no servidor; a edição torna o valor manual.
- **Sem chamada externa:** só dados do próprio escritório. Cron, retroativo e fornecedores sem mudança.
- **Caixa de publicações:** "Cadastrar processo" abre o formulário já com o CNJ e a busca.
- **Migration aditiva** `20261201120000_process_cnj_sources` (`tribunal`, `classe`, `fieldSources`, todas nulas).
- Detalhes e limitações em [DATA-MAPPING.md](./DATA-MAPPING.md#cadastro-pelo-cnj-etapa-3a).

## 30/11/2026 — Bloco A mesclado na `main` (não publicado)

- **PR #67** (`feat/monitoramento-bloco-a`) mesclado em 30/11/2026, merge `f25448c`. Gate aprovado. Os quatro commits do PR estão na `main`: `7488d97`, `305e349`, `d1989bb`, `6ae9b1a`.
- **Conteúdo:** A1 (ingestão central, MJ-001), A2 (OAB unificada, DJEN pela `MonitoredOab`), A7 (MJ-003, MJ-004), fluxo comercial do SIJ e a documentação deste diretório.
- **Migrations novas** (aditivas, ainda não aplicadas em produção): `20261127120000_sij_central_ingest` e `20261127180000_sij_activation_flow`.
- **Publicação:** fica com a FORGE. Roteiro em [RUNBOOK-A1.md → "Publicação do Bloco A"](./RUNBOOK-A1.md#publicação-do-bloco-a-forge).
- **LeadForge:** Feature-063 mesclada na `main` da LeadForge (PR #632, 28/11/2026). Contrato conferido nos dois lados: rotas, chave `lf063:<pedido>:<ação>:<seq>`, flag `LEGISPRO_SEND_SIJ_LIMITS` e ordem de publicação.
- **Fora deste bloco:** os hotfixes de autenticação, pagamento, telemetria, exclusão de usuários e frontend estão em `docs/reliability/CHANGELOG.md`. O ajuste de infraestrutura para 100 pessoas está na branch `feat/capacidade-infra-100` e não entra nesta publicação.
- **Próximas entregas:** A3, A4, A5 e A6 (ver [ROADMAP.md](./ROADMAP.md)). Nenhuma iniciada.

## 27/11/2026 — Integração com a Feature-063 da LeadForge (dev, não publicado)

- **Chamado estruturado:** `POST /api/platform/legispro/sij/v1/ativacoes` (`postSijActivation`).
  - O suporte fica só como reserva, se a rota responder 404 ou 501.
  - O canal fica gravado no pedido (`ticketChannel`) e nunca troca: um pedido, um chamado.
  - Erro de rede ou 5xx não cai na reserva; o mesmo canal é repetido com a mesma chave.
- **Solicitante:** só de usuário autenticado e ativo, com e-mail válido (zod), lido do banco. Nunca vazio nem inventado. Sem ele, a reserva não é usada (`NO_REQUESTER_EMAIL`).
- **Ponte v1:**
  - `register`: OAB → REGISTERED; o cliente vê "cadastrada no fornecedor".
  - Lista com `operation` e `updatedSince`, para reconciliação.
  - `confirm` passa a tratar desativação.
- **Desativação por cancelamento:** o cron reconcilia e gera um pedido `DEACTIVATE` por OAB (cancelamento, reembolso ou SIJ fora do plano; não por pendência de pagamento). A equipe confirma; nada é desligado sozinho.
- **Fatos:** `sijOabsActive` e `sijOabsPending` (custo e fila na Gestão SaaS).
- **Migration** `20261127180000_sij_activation_flow` ajustada (nunca foi aplicada):
  - colunas `operation`, `reason` e `ticketChannel`;
  - status `DONE`;
  - índice parcial por OAB + operação.
- **Teste existente** `facts/route.test.ts`: o objeto esperado ganhou os dois campos novos e o mock ganhou a tabela; nenhuma asserção foi removida.
- **LeadForge:** o plano da Feature-063 foi alinhado ao contrato (commit local `11fb39f9` na branch `feat/feature-063-monitoramento-legispro`).

## 27/11/2026 — Contratação, onboarding e ativação do SIJ (dev, não publicado)

- **Onboarding:**
  - passo 3 "Monitoramento jurídico" no popup de primeira entrada; os passos 1 e 2 continuam iguais;
  - rotas `GET` e `POST /api/painel/monitoramento/onboarding`;
  - preferências de aviso em `Setting.sij_notify_prefs`.
- **Pedido de ativação:**
  - `SijActivationRequest`: um OPEN por OAB, prazo de 24 h;
  - chamado pela ponte de suporte da LeadForge, com chave de idempotência;
  - reenvio automático: cron `/api/cron/sij-activation` a cada 30 min e ao abrir o painel.
- **Ponte v1:** `/api/platform/sij/v1/activation-requests` (listar, consultar, confirm, retro, suspend, cancel, failure). Exige `Idempotency-Key`; as respostas executadas ficam gravadas em `PlatformCommand`.
- **Retroativo** (`SijRetroUsage`, `src/lib/sij/retro.ts`):
  - gratuito na primeira OAB do escritório; os demais pagos, só após a confirmação de pagamento;
  - fatias de 30 dias com checkpoint e deduplicação;
  - modo histórico: sem aviso ao responsável e sem regra automática;
  - entrega só ao escritório que pediu;
  - roda só com `SIJ_CENTRAL_SYNC=1`.
- **Plano:** `limits.sijOabs` (padrão 1) e `limits.sijRetroMonths` (padrão 3) aceitos pela ponte de entitlements.
- **Tela:** o cartão "OABs monitoradas" mostra o pedido, o prazo, o chamado e o retroativo, e oferece a contratação quando falta plano ou vaga.
- **Migration** `20261127180000_sij_activation_flow`, aditiva. **Não aplicada em nenhum banco** (Docker Desktop parado).
- **Ferramenta de validação:** `scripts/sij/inspect-fields.ts`, que mostra só a estrutura, com trava de autorização. Não foi executada.

## 27/11/2026 — A2 completo; matriz de provedores; proposta do Provider Hub

- **A2.2 — DJEN pela OAB unificada:** `getDjenOabs` lê `MonitoredOab.djenEnabled`, na ordem de cadastro. Escritório ainda sem nenhuma linha lê a configuração antiga até o backfill. Toda escrita grava espelho em `Setting.djen_oabs`, o que permite voltar a imagem.
- **Limite do DJEN:** ligar o DJEN numa OAB respeita `limits.djenOabs` dentro de uma trava transacional. Teste com cliques simultâneos: 2 aceitos, 1 recusado (409).
- **MJ-004 corrigido:** sem OAB do escritório, nenhuma OAB é consultada. Removidos `parseOab` e `getConfiguredOab`, que usavam a `OFFICE_OAB` do ambiente.
- **Rota antiga `PATCH /api/painel/integracoes/djen`:** passa a gravar na OAB unificada.
- **Rotas novas:**
  - `PATCH /api/painel/integracoes/oabs/:id` (liga ou desliga o DJEN);
  - `DELETE /api/painel/integracoes/oabs/:id` (recusa com SIJ pedido ou ativo).

  O `GET` agora devolve também o uso do DJEN e se o plano permite o SIJ.

- **Tela:** cartão "OABs monitoradas" em Configurações → Publicações, no lugar do antigo cartão do DJEN. Mostra o DJEN por OAB e o status do SIJ; nunca diz "monitorada" antes da confirmação da plataforma.
- **Teste existente `src/lib/djen/oab-adicional.test.ts`:** ganhou um mock em memória de `MonitoredOab` e `Setting`. Nenhuma asserção foi alterada.
- **Documentação nova:** [PROVIDERS.md](./PROVIDERS.md) (matriz; DataJud `RESTRICTED` pela Portaria CNJ 374/2026) e [PROVIDER-HUB.md](./PROVIDER-HUB.md) (arquitetura mínima proposta).
- **Release estável:** a landing deixou de prometer "movimentações" (teste `landing-claims.test.ts`). O congelamento v2 tem gate próprio (ver `docs/reliability/RUNBOOK.md`).

## 27/11/2026 — Bloco A1 e A2 (núcleo), em dev, não publicados

- **A1 / MJ-001 — ingestão central** (`src/lib/sij/central-sync.ts`), ligada só com `SIJ_CENTRAL_SYNC=1` (padrão desligado = comportamento atual):
  - uma leitura por conta do fornecedor e por ciclo;
  - área de preparação da plataforma (`SijInboxItem`) e checkpoint persistente (`SijIngestCheckpoint`);
  - medição real de chamadas (`SijIngestRun.apiCalls`, retentativas incluídas);
  - distribuição só para OAB ACTIVE; conflito entre escritórios não entrega a ninguém;
  - item com falha de gravação é reprocessado sem nova chamada;
  - redistribuição após ativação, também sem chamada.
- **A2 — OAB monitorada** (`src/lib/sij/monitored-oab.ts`):
  - modelo `MonitoredOab` com os estados NONE → REQUESTED → REGISTERED → ACTIVE → SUSPENDED;
  - ACTIVE só por confirmação explícita da plataforma, com CHECK no banco;
  - compartilhamento só com aprovação;
  - backfill idempotente a partir de `User`, `Lawyer` e `Setting.djen_oabs`.
- Rotas novas:
  - escritório: `GET/POST /api/painel/integracoes/oabs`, `POST /api/painel/integracoes/oabs/:id/sij`;
  - plataforma: `GET /api/platform/sij/oabs`, `POST /api/platform/sij/oabs/:id`, `POST /api/platform/sij/backfill`.
- Cron e botão "Sincronizar" passam à ingestão central quando a flag está ligada.
- **MJ-003** corrigido (comentário de `sync.ts`).
- `sij/client.ts`: gancho `onAttempt` (medição). `publicacoes/sync.ts`: `processPage` exportado, com a lista de itens que falharam.
- Migration `20261127120000_sij_central_ingest`, só aditiva. Aplicada **apenas** em `legispro_test`.
- Testes: 13 de integração (`_test`, SIJ simulado no `fetch`), 9 de rota e 2 estáticos/unitários. Uma mutação proposital da regra de conflito foi detectada.
- Nenhuma chamada real ao SIJ. Nenhum dado real.

## 27/11/2026 — Projeto criado; auditoria da API SIJ

- Auditoria do OpenAPI público do SIJ (v2.0), extraído do Swagger UI. Snapshot versionado.
- Recuperado o contrato real observado em 10/11/2026, que só existia no repositório de origem.
- Matriz necessidade × API, mapeamento de dados, regras de negócio, onboarding e plano priorizado.
- Achados MJ-001 a MJ-006 registrados (SIJ-API-MATRIX, §5).
- **Sem alteração de código** nesta entrega. Nenhuma chamada ao SIJ.
- `.gitignore`: `docs/monitoramento-juridico/` liberado para versionamento.
