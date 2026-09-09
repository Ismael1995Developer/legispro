# Legal Workspace Architecture (proposta) — OSS-PROD-01

> **Proposta conceitual. Nada implementado.** Cobre PROD-04 (workspace de painel duplo Cliente/Processo), e a arquitetura de segurança de PROD-05 (Kanban) e PROD-06 (listas grandes) na medida em que afetam este workspace. Depende dos primitivos já especificados em `docs/legispro/design/LEGISPRO_DESIGN_SYSTEM.md` (Tabela, Modal, tokens) — este documento não os redefine.

## 1. Problema

Hoje (`docs/legispro/design/UX_AUDIT.md` §achado sobre Cliente/Processo), reconstruir o contexto de um caso exige abrir sequencialmente: a ficha do cliente, a aba de processos, um documento específico, a agenda do caso, o financeiro — cada troca de tab/rota descarta o que estava visível antes. Não existe hoje nenhum lugar onde "dados do caso" e "o que estou fazendo agora nesse caso" fiquem visíveis ao mesmo tempo.

## 2. Proposta — painel duplo redimensionável

```
┌───────────────────────┬─────────────────────────┐
│ CLIENTE / PROCESSO     │ CONTEXTO DE TRABALHO     │
│ (painel esquerdo)      │ (painel direito)         │
│                        │                          │
│ dados cadastrais       │ documento aberto          │
│ timeline               │ tarefa em edição          │
│ envolvidos             │ movimentação selecionada  │
│ financeiro (resumo)    │ notas                     │
│ documentos (lista)     │ [reservado: IA futura]    │
└───────────────────────┴─────────────────────────┘
```

- Biblioteca avaliada: `react-resizable-panels@4.12.4` (`OSS_PRODUCTIVITY_AUDIT.md` §5) — classificado `POC`.
- Painel esquerdo: reaproveita a estrutura de tabs já existente em `ClienteDetail.tsx`/`ProcessoDetail.tsx` (Cadastro/Processos/Ações/Acordos/Financeiro/Documentos/Agenda/Histórico) — **não é redesenhado**, só passa a ocupar a metade esquerda em vez da tela inteira.
- Painel direito: área de trabalho contextual — abre automaticamente quando o usuário clica um item do painel esquerdo (um documento, uma tarefa, uma movimentação), sem navegar para outra rota. Estado vazio (`<EmptyState>`, já especificado no Design System) quando nada está selecionado: "Selecione um documento, tarefa ou movimentação para trabalhar nele aqui."
- Divisor central arrastável (`react-resizable-panels`), tamanho persistido por usuário (`autoSaveId`, já nativo da lib) — cada advogado pode preferir 60/40 ou 50/50, a preferência não se perde entre sessões.

## 3. Por que reduz troca de contexto (a pergunta central da fase)

- Hoje: abrir um documento do processo = navegar para uma rota nova, perder a visão da timeline/dados do cliente que estava olhando. Depois: documento abre no painel direito, cliente/processo continua visível à esquerda — nenhuma navegação, nenhuma perda de contexto.
- Hoje: anotar uma nota sobre um evento da timeline exige lembrar o que viu, sair, achar onde anotar. Depois: painel direito permite nota lado a lado com o dado de origem.
- Reserva explícita de espaço para "IA futura" (o briefing pede **não implementar IA fake** — este documento só reserva o _slot_ de layout, não propõe nenhuma funcionalidade de IA concreta).

## 4. Responsividade — desktop, tablet, mobile

Layout de dois painéis lado a lado **não faz sentido abaixo de um breakpoint** (mesmo ponto levantado no audit da lib, §5 do audit de produtividade):

| Viewport                  | Comportamento                                                                                                                                                                                                                                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop (`lg:` 1024px+)   | Painéis lado a lado, divisor arrastável, tamanho persistido.                                                                                                                                                                                                                                                |
| Tablet (`md:` 768-1023px) | Painéis empilhados verticalmente (painel de contexto abaixo, altura fixa com scroll próprio) **ou** um único painel visível por vez com alternância por aba — decisão a validar na POC com um dispositivo real, não simulação de DevTools (mesmo critério de aceite já definido em `UX_MIGRATION_PLAN.md`). |
| Mobile (`<768px`)         | Painel de contexto vira uma tela cheia própria (navegação, não split) — o padrão "voltar" do celular precisa levar de volta ao painel do Cliente/Processo, nunca perder o estado de qual item estava selecionado.                                                                                           |

## 5. Acessibilidade

- Divisor (`handle`) precisa ser operável por teclado (`Tab` para focar, setas para redimensionar) — verificar se a configuração padrão da lib já entrega isso ou exige props extras (item de verificação da POC, não assumido).
- `aria-orientation="vertical"` no handle, `role="separator"` — padrão ARIA para painéis redimensionáveis.
- Ordem de leitura por leitor de tela: painel esquerdo antes do direito no DOM, independente da ordem visual (que já é natural aqui, mas vale confirmar).

## 6. Persistência — o que fica salvo e onde

| Estado                                      | Onde persiste                                                                                                                                                                                                     | Por quê                                                                                                           |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Tamanho dos painéis (proporção do split)    | `localStorage` (nativo de `react-resizable-panels`, por usuário/navegador)                                                                                                                                        | Preferência de UI pura, não precisa sincronizar entre dispositivos nem é dado de negócio.                         |
| Qual item está aberto no painel de contexto | URL (query param, ex. `?doc=123`)                                                                                                                                                                                 | Permite compartilhar/recarregar a página sem perder o que estava aberto — nunca só em estado de componente React. |
| Nunca                                       | Nenhum dado de caso/documento é cacheado fora do fluxo normal de API do LegisPro (RBAC/tenant continuam sendo resolvidos a cada carregamento, o painel de contexto não é um cache paralelo que ignora permissão). |

## 7. Kanban dentro do workspace (PROD-05) — autorização real fica no servidor

O painel esquerdo de Cliente já embute o quadro de Ações (`AcoesBoard`, ver `OSS_PRODUCTIVITY_AUDIT.md` §3). Regra de arquitetura, explícita e não negociável, para qualquer Kanban do LegisPro (atual ou futuro, dentro ou fora do workspace):

1. O evento de soltar um card (`onDragEnd`) dispara uma chamada de API — **nunca** atualiza o estado "como se tivesse dado certo" antes da resposta do servidor confirmar.
2. A rota de API que recebe a mudança de coluna/status revalida, no servidor, na ordem:
   - **Tenant**: o registro movido pertence ao tenant da sessão atual (`requireTenant`/equivalente já usado em todo o resto do LegisPro).
   - **RBAC**: o usuário tem permissão de editar aquele recurso (`requirePermission`, mesmo padrão de `src/lib/auth.ts`).
   - **Estado permitido**: a transição pedida (ex.: "Concluído" → "A Fazer") é uma transição de negócio válida — nem toda coluna aceita vir de qualquer outra.
   - **Regra de negócio específica**: ex., uma Ação não pode ser marcada concluída sem responsável atribuído (exemplo ilustrativo — regra real depende do domínio de Ações já existente).
3. Se o servidor rejeitar, o card **volta visualmente para a coluna original** (rollback otimista) — o usuário nunca fica olhando para um estado que na verdade não foi salvo.
4. Nenhuma diferença entre "quem pode ver o Kanban" e "quem pode mover um card" deve ser assumida implícita — verificar explicitamente as duas permissões (ver, mover) separadamente quando o RBAC granular já distinguir isso para o recurso.

Isso não é uma mudança de comportamento — é a formalização, por escrito, de uma disciplina que já existe hoje no LegisPro (nenhuma rota de API do painel confia em payload de client para autorização, confirmado em `OSS_PRODUCTIVITY_AUDIT.md` §3) — o valor deste documento é impedir que essa disciplina se perca quando o Kanban for expandido/reusado dentro do workspace ou em novos módulos.

## 8. Listas grandes dentro do workspace (PROD-06)

Painéis do workspace (lista de documentos do processo, timeline de eventos) usam `@tanstack/react-virtual` **só quando o volume justificar** (ver `OSS_PRODUCTIVITY_AUDIT.md` §6 — decisão já tomada ali). Regra explícita: **não virtualizar por padrão**. Critério de ativação:

| Contexto                                                                                         | Virtualizar?                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lista de documentos de um processo (tipicamente dezenas)                                         | Não, por padrão — `<DataTable>` normal.                                                                                                                                                                                             |
| Timeline de auditoria de um tenant grande (potencialmente milhares de eventos ao longo dos anos) | Sim, se a paginação já não for suficiente/o usuário precisar de scroll contínuo.                                                                                                                                                    |
| Lista de processos/clientes de um tenant muito grande (centenas a milhares)                      | Avaliar por tenant — a maioria dos tenants (escritórios pequenos, público inicial declarado no briefing) não vai precisar; manter paginação como padrão e reservar virtualização para quando um tenant real demonstrar necessidade. |

## 9. O que este documento não decide

- Se/quando a POC de `react-resizable-panels` é aprovada para implementação real — decisão de produto após a POC.
- Nenhuma funcionalidade de IA é especificada aqui além da reserva de espaço de layout.
- Nenhuma mudança em `AcoesBoard`/`agenda/KanbanBoard` é implementada — só o contrato de segurança que qualquer implementação futura precisa respeitar.
