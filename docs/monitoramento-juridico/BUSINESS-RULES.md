# Regras de negócio — planos, módulos e limites

**Fonte autoritativa:** a Gestão SaaS da LeadForge, que envia ao LegisPro o JSON `Tenant.entitlements` pela ponte (`/api/platform/tenants/[slug]/provision` e `entitlements`). O LegisPro **não conhece preços** e não deve fixá-los.

## O que existe hoje (código)

| Regra                | Onde                                                           | Comportamento                                                                                               |
| -------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Módulos              | `entitlements.modules` (`MODULE_KEYS` em `modules/catalog.ts`) | O módulo `sij` habilita a integração. Pelo código (Feature-043), vem no Plus/Premium ou como extra no Basic |
| Usuários             | `limits.users` + `assertUserSeat`                              | Transacional (BUG-002). **ACTIVE, SUSPENDED e INVITED ocupam vaga; INACTIVE libera**; reativar exige vaga   |
| Processos ativos     | `limits.activeProcesses`                                       | Transacional (BUG-002); arquivado e finalizado não contam; desarquivar e o pré-processo do contrato contam  |
| Armazenamento        | `limits.storageGb`                                             | Não transacional (DB-006, impacto pequeno)                                                                  |
| OABs do DJEN         | `limits.djenOabs` (1 a 5)                                      | Quantas OABs a tela do DJEN consulta                                                                        |
| Bloqueio de acesso   | `Tenant.accessBlock`                                           | Reembolso ou contratação pendente bloqueiam o login (decisão da LeadForge)                                  |
| Sincronização do SIJ | cron                                                           | Só para escritório `ACTIVE` com o módulo `sij`                                                              |

## Lacunas para a Etapa 6

| Lacuna                                                           | Impacto                                                                                                               |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Não há limite de **OABs monitoradas no SIJ**                     | O plano não controla o principal vetor de custo                                                                       |
| Não há limite nem medição de **consumo do SIJ**                  | Não dá para avaliar rentabilidade nem alertar (Etapa 10)                                                              |
| A OAB é cadastrada no SIJ **fora do sistema** (com o fornecedor) | "Ativar monitoramento" não pode ser automático hoje                                                                   |
| A regra de convite (INVITED) é implícita                         | Documentar e expor no painel (Etapa 7)                                                                                |
| Não há trilha de "ativado após pagamento confirmado" no LegisPro | O LegisPro confia no `entitlements` da LeadForge; a idempotência do pagamento é da LeadForge (fora deste repositório) |

## Usuário × OAB

Hoje a OAB fica no `User` (`oabNumber`, `oabState`, uma por usuário) e no `Lawyer` (parceiros, texto livre). O DJEN tem uma lista própria em `Setting`. **Não há** entidade "OAB monitorada" com dono, status e origem. Ela é necessária para a Etapa 7 (advogado com várias inscrições; administrativo sem OAB).

## OAB monitorada e distribuição (Bloco A1/A2, implementado em dev)

- **Estados no SIJ:**
  - `NONE`: cadastrada no LegisPro;
  - `REQUESTED`: o escritório pediu, e isso exige Processos + SIJ no plano;
  - `REGISTERED`: a plataforma cadastrou na conta do fornecedor;
  - `ACTIVE`: a plataforma **confirmou** que o fornecedor ativou;
  - `SUSPENDED`.

  ACTIVE nunca é automático: exige `confirmVendorActive: true` e quem confirmou, e o banco recusa ACTIVE sem esses dados.

- **DJEN:** `djenEnabled` é independente do SIJ. O DJEN consulta só as OABs com DJEN ligado, até `limits.djenOabs` (a trava impede que dois cliques passem do limite). Sem OAB, nada é consultado (MJ-004).
- **Remoção:** uma OAB com SIJ pedido, cadastrado ou ativo não pode ser removida pelo escritório; antes, a plataforma precisa suspender.
- **Quem recebe:** um escritório só recebe se cumprir tudo:
  - status `ACTIVE`, sem `accessBlock`;
  - Processos + SIJ no plano (Basic com o adicional, Plus/Premium);
  - sincronização não pausada;
  - a OAB citada em ACTIVE **na mesma conta do SIJ**.

  Tenant antigo sem plano (`entitlements = null`) segue a regra existente (todos os módulos), mas também depende de OAB ACTIVE.

- **Sem identificação, sem entrega:** item sem OAB, ou com OAB não ativa, fica `UNASSIGNED` na área da plataforma.
- **Mesma OAB em dois escritórios:** a ativação é recusada sem `allowShared`, e se o dado já existir sem aprovação, o item fica `CONFLICT` e não vai a ninguém. Aprovar o compartilhamento é decisão comercial, e depende de o fornecedor aceitar a conta compartilhada (não presumido).
- **Consumo pago:** a ingestão não chama o SIJ se não houver ao menos um escritório elegível com OAB ACTIVE. O botão "Sincronizar" do escritório não chama o SIJ.
- **Sem limites novos:** `sijOabs` e a franquia de consumo continuam pendentes da LeadForge (B2). Nenhum preço ou quantidade foi fixado.
