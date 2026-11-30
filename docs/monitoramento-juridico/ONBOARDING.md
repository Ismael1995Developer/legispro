# Onboarding

## Como funciona hoje (código deste repositório)

- `GET /api/painel/onboarding` repassa `fetchOnboardingView` da **LeadForge** (`src/lib/ia/leadforge-client.ts`). Quem decide os passos, o texto e o que está "feito" é a LeadForge. As perguntas atuais vivem lá, fora deste repositório.
- O LegisPro só mostra o cartão (`components/painel/onboarding/OnboardingCard.tsx`) com os passos e links (`safePanelHref`). O `POST` adia o cartão por alguns dias ("continuar depois").
- Os fatos que a LeadForge usa para marcar passos vêm de `/api/platform/tenants/[slug]/facts`: membros, último login, clientes, processos, importações, **OAB do DJEN configurada** e contato do escritório.

## Problemas encontrados

| Problema                                           | Detalhe                                                                                                                                      |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Sem etapa de OAB/monitoramento do lado do LegisPro | O "OAB configurada" que a LeadForge vê é a do **DJEN** (lista em `Setting`), não a do SIJ, e não a `User.oabNumber` usada pelo filtro do SIJ |
| Duas fontes de OAB que não conversam               | O DJEN lê `Setting.djen_oabs`; o SIJ filtra por `User.oabNumber/oabState` e `Lawyer.oab`. Uma OAB cadastrada num lugar não vale no outro     |
| Ativar o SIJ não tem efeito automático             | A OAB precisa ser cadastrada na conta SIJ com o fornecedor (MJ-002)                                                                          |
| Sem estado de progresso no LegisPro                | "Salvar e continuar" depende da LeadForge                                                                                                    |

## Proposta (Etapa 5), a validar com a LeadForge

O fluxo em 8 passos (boas-vindas → dashboard) fica numa máquina de estados **no LegisPro**, gravada por escritório e idempotente: repetir um passo não repete efeito. Para o SIJ:

- **Plano sem SIJ:** grava a OAB e mostra os benefícios e o preço lido da LeadForge. Nenhuma chamada ao SIJ.
- **Plano com SIJ:** grava a OAB e cria um **pedido de monitoramento** com status (`PENDENTE_FORNECEDOR` → `ATIVO`), porque o cadastro no SIJ é manual até o fornecedor oferecer API. A importação mostra o que já chega pela conta SIJ para aquela OAB (janela inicial de 30 dias).
- **Pagamento duplicado / webhook repetido:** chave idempotente por escritório + OAB; o pedido é criado uma vez só.

## Implementado em dev (27/11/2026): contratação e ativação do SIJ

**Primeira entrada (popup do Admin):**

1. Áreas de atuação (como antes).
2. Formas de pagamento (como antes).
3. **Monitoramento jurídico** (novo):
   - nome profissional;
   - número da OAB e UF da inscrição;
   - OABs adicionais até `limits.sijOabs`;
   - "Buscar minhas informações jurídicas dos últimos três meses", **desmarcado**. O período vem da LeadForge, e o gratuito vale para a primeira OAB;
   - como quer ser avisado (e-mail, painel, resumo diário).
4. "**Cadastrar OAB depois**" conclui sem OAB. O cartão "OABs monitoradas", em Configurações → OABs e publicações judiciais, faz o mesmo depois.

**O que acontece ao concluir** (`POST /api/painel/monitoramento/onboarding`):

| Situação                                        | Resultado                                                                                                       |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Basic sem o adicional                           | OAB gravada, DJEN ligado (gratuito). Oferta do módulo SIJ. **Nenhum chamado, nenhuma cobrança**                 |
| Basic com o adicional, Plus ou Premium          | Pedido de ativação persistente (OAB → REQUESTED), chamado na LeadForge, prazo de **até 24 h** exibido no painel |
| OAB além de `limits.sijOabs`                    | A OAB fica cadastrada. O SIJ responde 409 com a oferta de OAB adicional; nada é cobrado                         |
| Formulário reenviado ou pagamento repetido      | Mesmo pedido e mesmo chamado (índice parcial + chave de idempotência)                                           |
| LeadForge fora do ar                            | Pedido gravado, chamado PENDING e reenviado automaticamente                                                     |
| Assinatura cancelada, reembolso ou SIJ retirado | Pedido de **desativação** no fornecedor para a equipe (evita custo recorrente); a OAB muda só com a confirmação |

**Depois:**

- A OAB **só** fica ACTIVE pela confirmação administrativa (`POST /api/platform/sij/v1/activation-requests/:id/confirm`) após o cadastro efetivo no fornecedor.
- O retroativo roda **depois** da ativação, em fatias de 30 dias, com checkpoint e deduplicação, e sem aviso por evento antigo.
- O resumo da importação aparece no cartão.

Contrato completo: [LEADFORGE-CONTRACT.md](./LEADFORGE-CONTRACT.md).
