# Quick Actions Spec (proposta) — OSS-PROD-01 / PROD-10

> **Proposta de padrão reutilizável. Nada implementado.** Não introduz nenhuma biblioteca nova — é um padrão de componente/arquitetura sobre o que já existe (`Button` do design system, rotas de criação já existentes por módulo).

## 1. Objetivo

Um único padrão de "+Ação" que muda de conteúdo conforme o contexto da tela, em vez de cada tela ter seu próprio botão "Novo X" desconectado das outras. Reduz a pergunta recorrente "onde eu crio uma tarefa a partir daqui" — a resposta é sempre a mesma: o botão `+Ação` no canto superior da tela atual.

## 2. Contrato do componente (proposta)

```ts
// Pseudocódigo de especificação — não implementado nesta fase
interface QuickAction {
  id: string;
  label: string; // "Processo", "Tarefa", "Documento"...
  icon: LucideIcon; // já usando lucide-react, biblioteca de ícone já adotada no painel
  run: () => void; // abre o Modal/Drawer de criação correspondente (LEGISPRO_DESIGN_SYSTEM.md §6.2)
  requiredPermission?: { resource: string; action: PermissionAction };
}

interface QuickActionsMenuProps {
  actions: QuickAction[]; // já filtradas por RBAC antes de chegar aqui — mesma regra de COMMAND_PALETTE_SPEC.md §4
}
```

**Mesma lista, duas superfícies**: as `QuickAction[]` de uma tela são a **mesma fonte** consumida pelo botão `+Ação` da tela E pelas "ações rápidas contextuais" da Command Palette (`COMMAND_PALETTE_SPEC.md` §5) — nunca duas listas mantidas em paralelo que podem divergir (uma ação nova adicionada ao botão da tela aparece automaticamente no Ctrl+K, e vice-versa).

## 3. Conjuntos de ação por contexto (exemplos do briefing, ainda não implementados)

| Contexto                                        | Ações                                                                                   |
| ----------------------------------------------- | --------------------------------------------------------------------------------------- |
| Dentro de um Cliente                            | + Processo, + Tarefa, + Documento, + Agendamento, + Lançamento, + Nota                  |
| Dentro de um Processo                           | + Movimentação, + Prazo, + Audiência, + Documento, + Tarefa, + Nota                     |
| Fora de um caso específico (Dashboard, Meu Dia) | + Cliente, + Processo, + Lead — ações "de entrada", sem contexto de caso pré-preenchido |

## 4. RBAC — mesma regra da Command Palette, sem exceção

Uma ação sem permissão **não aparece no menu** — não é desabilitada visível, não é escondida por CSS. Reaproveita `can()` do motor de permissões já existente, exatamente como especificado em `COMMAND_PALETTE_SPEC.md` §4. A rota de API que a ação dispara (ex.: criar Processo) já valida RBAC/tenant de qualquer forma — o filtro no menu é conveniência de UX, não a única defesa.

## 5. Preenchimento de contexto — por que isso poupa digitação repetida

O ganho real de produtividade de uma quick action não é só "menos cliques para abrir o formulário" — é **o formulário já abrir com o contexto certo preenchido**:

- `+ Processo` dentro de um Cliente → formulário de novo Processo abre com `clienteId` já preenchido, campo de cliente bloqueado/pré-selecionado (não precisa buscar o cliente de novo).
- `+ Movimentação` dentro de um Processo → já sabe qual processo, não pede para escolher de uma lista.
- `+ Tarefa` dentro de um Processo → já sugere vincular a tarefa àquele processo/cliente, sem obrigar (o usuário pode desvincular se for uma tarefa avulsa).

Esta é a resposta direta à régua de produtividade do briefing ("reduz digitação repetida") — sem esse preenchimento automático, a quick action é só um atalho de navegação, não um ganho real.

## 6. UI

- Botão único `+Ação` (ou "+" com label dependendo do espaço disponível), posição consistente (canto superior direito do painel de conteúdo) em toda tela que tiver quick actions — nunca em posições diferentes por tela.
- Abre um menu dropdown simples (não precisa de Command Palette completa para isso — é uma lista curta, 4-6 itens tipicamente) — usar o mesmo padrão de menu acessível já existente (`UserMenu.tsx` já tem essa mecânica no painel, reaproveitar o padrão, não reinventar).
- Cada item do menu abre um `<Modal>`/`<Drawer>` (já especificado em `LEGISPRO_DESIGN_SYSTEM.md` §6.2) com o formulário de criação correspondente — nunca navega para uma rota nova só para criar um registro simples (evita perder o contexto da tela atual, mesmo princípio do workspace em `LEGAL_WORKSPACE_ARCHITECTURE.md`).

## 7. Acessibilidade

- Botão `+Ação` com `aria-label` explícito (nunca só o ícone "+" sem texto acessível).
- Menu dropdown segue o mesmo padrão ARIA de `menu`/`menuitem` já esperado de `UserMenu.tsx` — reaproveitar, não redesenhar do zero.
- Atalho de teclado opcional por ação específica é decisão de implementação futura, não desta fase.

## 8. Métricas (ligação com PROD-12)

Eventos a instrumentar quando implementado: `+Ação` aberto (por tela), ação específica selecionada (por tipo), taxa de conclusão do formulário aberto via quick action vs. taxa de abandono — ver `PRODUCTIVITY_ROADMAP.md` §Métricas.

## 9. O que não é decidido aqui

- Lista exaustiva final de ações por tela — os exemplos acima são os do briefing, a lista real é definida na fase de implementação, tela a tela.
- Nenhum código é escrito nesta fase.
