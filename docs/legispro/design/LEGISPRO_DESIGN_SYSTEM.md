# LegisPro Design System (proposta) — OSS-UX-01

> **Proposta documentada. Nada aqui foi implementado.** Fundamenta-se no inventário de `UX_AUDIT.md` (o que já existe e já funciona) + dados do skill UI/UX Pro Max (`docs/legispro/oss/UI_UX_PRO_MAX_ADOPTION.md`). Onde o código atual já converge para a decisão certa (cores de status, radius, Button/Select), este documento **formaliza**, não substitui. Onde há lacuna real (Tabela, Modal, tipografia do painel, cor de marca do produto), propõe algo novo e concreto.
>
> **Atualização CONS-04 (consolidação, 09/09/2026)**: `#14345A` (§2.1) é oficializada como **cor candidata oficial do produto** — contraste recalculado de forma independente nesta revisão (fórmula WCAG de luminância relativa, não reaproveitando o número anterior sem checar): **12,59:1 contra branco, nível AAA**, confirmado. Oficializar a direção não significa implementá-la: **nenhuma tela do painel muda de cor nesta fase** — permanece proposta documentada até uma fase de implementação futura aprovada separadamente (ver `docs/legispro/productivity/LEGISPRO_PRODUCTIVITY_MASTER_PLAN.md`, Onda 0/1).

## 0. Princípios (derivados do briefing)

1. **Densidade com clareza** — o usuário é advogado/secretária processando dezenas de casos por dia; esconder informação atrás de cliques extras é pior do que uma tela mais densa bem organizada.
2. **Sóbrio, não estéril** — profissional e confiável sem parecer ferramenta de desenvolvedor (sem glassmorphism, sem gradiente roxo/rosa de IA, sombra mínima) e sem parecer site institucional de escritório (sem vermelho/dourado "solene", sem foto de advogado de terno).
3. **Uma cor de destaque, usada com intenção** — cor não é decoração; comunica estado (perigo, sucesso, atenção) ou hierarquia (ação primária). Tudo que não precisa comunicar algo fica neutro.
4. **Acessível por padrão, não como camada extra** — contraste, foco visível e alvo de toque adequados são requisito de aceite de qualquer componente novo, não um "passo de revisão" posterior.
5. **Consolidar o que já existe** — Button/Select/CurrencyInput já são bons; a prioridade é estender esse padrão a Tabela/Modal/Badge, não reinventar o que funciona.

Classificação de estilo (skill UI/UX Pro Max, `data/styles.csv`): **Minimalism & Swiss Style** como base ("Enterprise apps, dashboards... professional tools", complexidade baixa, hover sutil 200-250ms) + **Accessible & Ethical** como camada de rigor (contraste 4.5:1 base/7:1 alvo, foco 3-4px, alvo de toque 44×44px) + convenções de cor do perfil **Data-Dense Dashboard** para status/gráficos. Evitados deliberadamente: Glassmorphism, Neumorphism, gradientes decorativos — exatamente os estilos que o briefing pede para evitar.

---

## 1. Escopo de aplicação — só o painel

Tudo abaixo se aplica a `src/app/painel/**` / `src/components/painel/**`. O site institucional (`karinepaulinoadvocacia.com.br`, marketing + blog) **mantém sua identidade atual** (vermelho/dourado, Lato/Lora/Nunito) — é a marca de UM tenant, não do produto. Qualquer implementação futura deve escopar as mudanças (classe/seletor no shell do painel), nunca editar tokens globais que a marketing site também consome. Ver achado #1 de `UX_AUDIT.md`.

---

## 2. Cor

### 2.1 Por que muda

O painel hoje herda `primary`/`brand-primary` do vermelho institucional de UM tenant (`#8b0000`). Proposta: o **produto LegisPro** (chrome do painel — nav ativa, botão primário, anel de foco, links) passa a usar um **azul-marinho neutro, próprio do produto**, independente de qualquer tenant. Justificativa:

- Bate com o pedido explícito do briefing: "jurídica sem parecer site institucional de advocacia" — vermelho+dourado é precisamente o estereótipo visual de site de escritório; azul-marinho sóbrio é o que produtos B2B jurídicos/SaaS usam (Clio, PracticePanther, MyCase — e a própria recomendação do skill UI/UX Pro Max para "Legal Services"/"B2B Service"/"CRM & Client Management": azul profissional/marinho).
- Resolve o problema arquitetural (§1) sem exigir nenhuma migração de dado — é só o valor de uma CSS custom property (`--brand-primary`, que **já existe separada** de `--primary` no código atual — só nunca foi de fato usada de forma consistente).
- Contraste verificado (fórmula WCAG, luminância relativa), não estimado:

| Token                                                                | Hex       | Contraste vs. branco          | Nível |
| -------------------------------------------------------------------- | --------- | ----------------------------- | ----- |
| `--brand-primary` (base, texto sobre fundo / fundo com texto branco) | `#14345A` | **12,59:1**                   | AAA   |
| `--brand-primary-hover` (estados hover de botão/link)                | `#1B4368` | 10,25:1                       | AAA   |
| `--brand-primary-active` (estado pressed)                            | `#0F2A47` | 14,56:1                       | AAA   |
| `--brand-primary-light` (fundo sutil, texto escuro por cima)         | `#E8EEF5` | — (uso como fundo, não texto) | —     |

### 2.2 Tokens propostos (CSS custom properties, escopados ao painel)

```css
/* Escopo: dentro do shell do painel (ex.: seletor no root do PanelShell) */
--brand-primary: 209 62% 22%; /* #14345A em HSL, para compor com o padrão shadcn já usado */
--brand-primary-hover: 207 58% 27%; /* #1B4368 */
--brand-primary-active: 210 65% 17%; /* #0F2A47 */
--brand-primary-light: 210 38% 94%; /* #E8EEF5 */
--brand-primary-foreground: 0 0% 100%; /* branco — texto sobre brand-primary */
```

`primary`/`primary-dark`/`secondary` (vermelho/dourado) **continuam existindo e inalterados** — são do site institucional, fora de escopo. `tailwind.config.js` já expõe `brand-primary` como nome de classe Tailwind (`bg-brand-primary`, `text-brand-primary` etc.) — só o **valor** muda.

### 2.3 Cores semânticas de status (formalização do que já é usado na prática)

Já emergente no código real (ver achado "o que já está bem" em `UX_AUDIT.md`) e alinhado à recomendação do perfil Data-Dense Dashboard do skill:

| Semântica                        | Cor                                                 | Uso                                        |
| -------------------------------- | --------------------------------------------------- | ------------------------------------------ |
| Sucesso / pago / concluído       | `emerald-600` (`#059669`) texto, `emerald-50` fundo | Badge de status, valor financeiro positivo |
| Aviso / pendente / atenção       | `amber-600` (`#d97706`) texto, `amber-50` fundo     | Prazo próximo, pendência                   |
| Perigo / atrasado / urgente      | `red-600` (`#dc2626`) texto, `red-50` fundo         | Prazo vencido, ação destrutiva             |
| Informativo / neutro-informativo | `brand-primary` texto, `brand-primary-light` fundo  | Novo, em andamento sem urgência            |
| Neutro/inativo                   | `gray-500` texto, `gray-100` fundo                  | Cancelado, arquivado, rascunho             |

Regra explícita: **cor nunca é o único portador de significado** (diretriz WCAG 1.4.1 e UUPM "Accessible & Ethical" — "Symbol-based colors, not color-only") — todo badge de status carrega também texto (ex.: "Pago", não só uma bolinha verde); todo indicador de prioridade no Kanban carrega ícone ou label, não só a cor da borda.

### 2.4 Neutros (texto/superfície) — regra de contraste explícita

Medido: `text-gray-500` (`#6b7280`, hoje 241 usos no painel) tem **4,83:1** contra branco — passa AA, falha AAA por pouco. Regra proposta:

- `gray-900`/`gray-800` — texto primário (títulos, valores de tabela). Sempre.
- `gray-600` (`#4b5563`, **7,56:1**) — texto secundário/legenda que precisa ser confortavelmente legível (rótulo de campo, texto de ajuda).
- `gray-500` — **só para texto grande (≥18px) ou ícones**, nunca para texto pequeno de leitura obrigatória (evita repetir o padrão que gerou os remendos de `globals.css`).
- `gray-200`/`gray-100` — bordas e fundos de zebra/hover, nunca texto.

### 2.5 Backgrounds e superfícies

| Camada                                             | Token                                                  | Valor                  |
| -------------------------------------------------- | ------------------------------------------------------ | ---------------------- |
| Fundo de página                                    | `--background` (painel)                                | `gray-50` (`#f9fafb`)  |
| Superfície elevada (card, tabela, modal)           | `--surface`                                            | Branco                 |
| Superfície hover (linha de tabela, item de lista)  | —                                                      | `gray-50` sobre branco |
| Borda padrão                                       | `--border`                                             | `gray-200` (`#e5e7eb`) |
| Borda de destaque (campo focado, card selecionado) | `brand-primary` a 100% ou anel `ring-brand-primary/30` | —                      |

---

## 3. Tipografia

### 3.1 Decisão

Painel migra para **Inter** (UI + corpo, incluindo números tabulares) — deixando Lato/Lora/Nunito só para o site institucional. Justificativa:

- Inter tem `font-variant-numeric: tabular-nums` madura e testada para dados densos — crítico no Financeiro (colunas de valores precisam alinhar dígito a dígito) e no Dashboard (KPIs). Nenhuma das três fontes atuais foi escolhida pensando nisso.
- Recomendação direta do skill UI/UX Pro Max para o perfil "Minimal Swiss" (`typography.csv`): _"Dashboards, admin panels, documentation, enterprise apps, design systems"_ — exatamente a categoria do painel.
- Peso variável único (100-900) — carrega menos que manter 3 famílias completas com múltiplos pesos/itálicos (`fonts.css` atual: Lato 10 variações + Lora 8 + Nunito 12 = 30 arquivos de fonte).

Títulos de seção (`h1`-`h3` dentro do painel) usam **Inter também**, com peso 600/700 — sem introduzir uma segunda família só para heading (decisão deliberada: o briefing pede "sóbrio", uma família bem trabalhada com pesos é mais sóbria que duas famílias competindo, que é o problema atual com Nunito forçado por `!important`).

### 3.2 Escala

| Uso                          | Tamanho                   | Peso                | Line-height |
| ---------------------------- | ------------------------- | ------------------- | ----------- |
| Título de página (H1)        | 24px (`text-2xl`)         | 700                 | 32px        |
| Título de seção/card (H2/H3) | 18px (`text-lg`)          | 600                 | 28px        |
| Corpo/tabela                 | 14px (`text-sm`)          | 400                 | 20px        |
| Legenda/rótulo               | 13px (`text-xs` ajustado) | 500                 | 18px        |
| Valor de KPI (dashboard)     | 28-32px                   | 700, `tabular-nums` | 36px        |

### 3.3 Escopo técnico

Carregar via `next/font/google` (não `@font-face` manual — ganha subsetting e `font-display: swap` automáticos) dentro do layout do painel especificamente (`src/app/painel/(protected)/layout.tsx`), aplicando uma classe (`font-panel`) só na subárvore do painel — nunca tocar `src/app/layout.tsx` raiz nem `fonts.css` (que o site institucional continua usando).

---

## 4. Espaçamento, radius, sombra

Reaproveita a escala padrão do Tailwind (múltiplos de 4px) — não é criada uma escala nova. Documentado aqui é **qual passo usar em qual contexto**, para parar a divergência ad-hoc atual:

| Contexto                                      | Valor                              |
| --------------------------------------------- | ---------------------------------- |
| Padding interno de card/painel                | `p-4` (mobile) / `p-6` (desktop)   |
| Gap entre campos de formulário                | `space-y-4`                        |
| Padding de célula de tabela                   | `px-4 py-3`                        |
| Gutter de página (margem lateral do conteúdo) | `px-4` (mobile) / `px-8` (desktop) |
| Gap entre cards de um grid de KPIs            | `gap-4`                            |

**Radius** — mantém `--radius: 0.5rem` (8px) já existente, já é a escolha certa (sóbrio, não infantilizado):

- `rounded-lg` (8px): botões, inputs, cards, modais.
- `rounded-md` (6px): badges, chips, itens de menu.
- `rounded-full`: avatar, indicador de contagem (dot), pílula de status circular.

**Sombra** — briefing pede explicitamente evitar "sombras exageradas". Escala de 2 níveis só:

- `shadow-sm` — cards, dropdowns, popovers.
- `shadow-md` — modais/drawers (a ÚNICA elevação "alta" do sistema).
- Nunca `shadow-lg`/`shadow-xl`/`shadow-2xl` em componentes de painel.

---

## 5. Estados (interação)

Aplicável a qualquer componente interativo (botão, link de nav, linha de tabela clicável, item de kanban):

| Estado                           | Regra                                                                                                                                                                 |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover                            | Transição 150-200ms, muda só `background-color`/`border-color` (nunca tamanho/posição — evita "pulo" de layout)                                                       |
| Focus (teclado)                  | Anel visível `ring-2 ring-brand-primary ring-offset-2`, **sempre**, sem exceção — nenhum componente novo pode usar `outline-none` sem substituto (achado #8 do audit) |
| Active/pressed                   | `brand-primary-active` (mais escuro)                                                                                                                                  |
| Disabled                         | `opacity-50 cursor-not-allowed`, nunca some o elemento (usuário precisa entender que a ação existe mas está bloqueada e por quê, via `title`/texto de ajuda)          |
| Loading (botão)                  | Spinner substitui o ícone/texto do lado esquerdo, botão fica `disabled`, largura não muda (evita pulo) — já é o padrão do `Button` atual (`loading` prop), manter     |
| Selected                         | `bg-brand-primary-light border-brand-primary`                                                                                                                         |
| `prefers-reduced-motion: reduce` | Toda transição/animação (incluindo drag do Kanban, abertura de modal, skeleton pulse) reduz a `transition: none` ou duração ~0 — obrigatório, não best-effort         |

---

## 6. Componentes — especificação por lacuna identificada no audit

### 6.1 Tabela (`<DataTable>`) — maior ganho, ver achado #2

Componente único em `src/components/ui/`, substituindo a receita copiada em 20 arquivos.

- API mínima: `columns: Column<T>[]` (`{key, header, render?, align?, width?}`), `rows: T[]`, `keyField`, `onRowClick?`, `loading?`, `emptyState?: ReactNode`.
- Wrapper `overflow-x-auto` obrigatório embutido (resolve diretriz UUPM #71 — tabela nunca mais quebra o layout em mobile).
- Header sticky opcional (`stickyHeader?: boolean`) para listas longas (Financeiro, Processos).
- Estado vazio e loading (skeleton de linhas, não spinner central) embutidos por padrão — nenhuma tela precisa reimplementar.
- Célula numérica usa `tabular-nums` automaticamente quando `align: "right"`.
- Acessibilidade: `<table>` semântico real (não `<div>` fake-table), `<th scope="col">`, linha clicável vira `<tr>` com `tabIndex=0`+`role="button"`+handler de `Enter`/`Space` quando `onRowClick` é passado (hoje nenhuma linha clicável do painel é operável por teclado).

### 6.2 Modal/Drawer acessível (`<Modal>`, `<Drawer>`)

Resolve achado #3. Baseado em `@headlessui/react` (**já é dependência instalada, zero uso hoje** — usar em vez de adicionar nova lib) `Dialog`/`Transition`, que já entrega de graça: portal, focus trap, `role="dialog"`/`aria-modal`, fechar com Escape, restaurar foco ao fechar.

- `<Modal>`: centralizado, `shadow-md`, `max-w-{sm,md,lg,xl}`, para formulários curtos/confirmação.
- `<Drawer>`: slide-over lateral (direita), para formulários longos (ex.: os que hoje são modais de agenda/AcordoDetail com muito conteúdo) — mesmo padrão de acessibilidade, generaliza o comportamento que `PanelShell` já implementa manualmente para seu próprio drawer mobile (Escape, backdrop, scroll-lock) — reaproveitar essa lógica já testada, não reinventar.
- `ConfirmDialog`/`useConfirmDialog` existentes são **migrados para usar `<Modal>` por baixo**, mantendo a mesma API pública (`isOpen`, `onConfirm` etc.) — nenhum call site precisa mudar.

### 6.3 Badge (`<StatusBadge>`)

Formaliza os `<span>` de status hoje espalhados. Props: `status: "success" | "warning" | "danger" | "info" | "neutral"`, `label: string` (texto sempre obrigatório — nunca só cor, §2.3), `icon?`. Reaproveita as cores de §2.3.

### 6.4 Formulário

- Padronizar em **react-hook-form** para toda tela nova (já usado em 4 arquivos; `AcaoForm`/`ContratoForm`/`AcordoForm` — os 3 maiores arquivos hand-managed — migram _só quando forem tocados por outro motivo_, não como projeto dedicado agora).
- Extrair `<FormField>` (label + input/select/textarea + mensagem de erro + helper text) — substitui a `inputClass` string repetida por arquivo.
- `MaskedInputRHF.tsx` (hoje morto): ou é adotado de fato para campos mascarados dentro de react-hook-form, ou é removido — decisão tomada na fase de migração, não aqui.

### 6.5 Alertas (inline, não-modal)

`<Alert variant="success|warning|danger|info">` — banner inline (ex.: "Este processo tem 2 prazos vencidos"), reaproveita as mesmas 5 cores semânticas de §2.3, ícone à esquerda obrigatório (nunca só cor de fundo).

### 6.6 Timeline

Usado hoje implicitamente em "Histórico" (ClienteDetail) sem componente dedicado. Proposta: `<Timeline>` com nós verticais, cada item `{timestamp, actor, description, icon?}` — reaproveita os dados de `AuditLog` já existentes no schema, só falta a representação visual consistente (hoje cada tela que mostra histórico monta sua própria lista).

### 6.7 Kanban (`<KanbanBoard>`)

Resolve achado #4 — unifica `AcoesBoard` e `agenda/KanbanBoard` sobre uma única implementação de `@dnd-kit/core`, com `columns: {id, label, color}[]` e `renderCard` customizável por consumidor (Ações e Agenda continuam podendo mostrar campos diferentes no card, só a mecânica de drag/coluna/estado é compartilhada). Cor de coluna/prioridade passa a vir de §2.3, nunca mais hardcoded local por arquivo.

### 6.8 Dashboards

Mantém a estrutura atual de `DashboardHome.tsx` (cards executivos + gráficos) — já é o padrão certo. Formaliza: KPI card usa `tabular-nums`, todo gráfico usa as 5 cores semânticas de §2.3 como paleta (nunca cor arbitrária nova por gráfico), toda métrica com variação (↑/↓) usa cor + seta + texto (nunca só cor, mesma regra de §2.3).

### 6.9 Estados vazios (`<EmptyState>`)

O texto "Nenhum X encontrado" já é consistente (achado #9 do audit, 45/50 arquivos) — só falta o componente visual (ícone + título + texto + ação opcional, ex.: "Nenhum cliente encontrado" + botão "Cadastrar cliente").

### 6.10 Loading/Skeleton

Regra: **skeleton para carregamento de lista/tabela/card** (preserva layout, evita "salto" — diretriz UUPM #19), **spinner inline só dentro de botão** (ação em andamento). Nunca mais "tela toda substituída por spinner central" para uma tela que já tem estrutura conhecida (ex.: uma lista sempre vai virar uma tabela — mostrar o esqueleto da tabela, não um spinner genérico).

---

## 7. Grid e responsividade

- Breakpoint principal do shell continua `lg` (1024px) — já correto e testado (sidebar colapsa/vira drawer nesse ponto).
- Grid de conteúdo: `grid-cols-1` mobile → `grid-cols-2` `md` → `grid-cols-3`/`4` `lg`+ para cards de KPI/listagem em grid.
- Tabelas: `overflow-x-auto` sempre (§6.1) — nunca layout de card forçado em mobile _a menos que_ a tabela tenha mais de 5 colunas (aí sim, card empilhado é mais legível que scroll horizontal longo).
- Touch target mínimo 44×44px em qualquer elemento tocável em contexto mobile (linha de tabela clicável, item de kanban, botão de ícone) — hoje não verificado consistentemente; vira requisito de aceite de componente novo.

---

## 8. Navegação e Command Palette (visão — não implementado nesta fase)

`PanelNav.tsx` (array central `sections`/`items`) já é a estrutura correta para alimentar uma busca universal futura — não precisa ser refeita, só **consumida** por um novo Command Palette:

- **Ctrl+K / Cmd+K** abre paleta de comando (`cmdk`, Grupo B — registrado em `docs/legispro/oss/OSS_GROUP_A_ADOPTION.md`, não instalado ainda) — busca fundida de: itens de nav (`PanelNav.sections`), clientes recentes, processos recentes, ações rápidas ("Novo cliente", "Novo processo", "Nova ação").
- Atalhos de teclado (`react-hotkeys-hook`, Grupo B) para as ações mais repetidas do dia a dia — ex. `g d` (go to dashboard), `g c` (go to clientes) — padrão "leader key" já comum em ferramentas produtivas (Linear, GitHub).
- Busca dentro de listas longas (Processos, Clientes) usando `Fuse.js` (Grupo B) client-side para o conjunto já carregado na página — **nunca** como substituto de busca no PostgreSQL para o dataset completo (nota já registrada no doc do Grupo B: risco de parecer "busca completa" sem ser).
- `react-window` (Grupo B) para o Kanban/listas quando um tenant tiver centenas de itens numa coluna/lista — evita re-render de DOM inteiro a cada drag.

Nenhuma dessas libs é instalada nesta fase — é intenção de arquitetura para quando a fase de implementação (fora do escopo OSS-UX-01) for aprovada.

---

## 9. Acessibilidade — requisitos de aceite (todo componente novo)

Obrigatório, não best-effort, por componente do design system:

- [ ] Contraste de texto ≥ 4.5:1 (normal) / 3:1 (grande) — verificado numericamente, não "parece ok".
- [ ] Foco visível (`ring-2 ring-brand-primary ring-offset-2`) em todo elemento interativo, sem exceção.
- [ ] Navegável 100% por teclado (Tab/Shift+Tab/Enter/Space/Escape conforme o padrão ARIA do widget).
- [ ] `prefers-reduced-motion: reduce` respeitado (nenhuma animação continua rodando).
- [ ] Labels reais (`<label for>` ou `aria-label`) em todo input/botão-ícone — nunca só placeholder.
- [ ] `aria-*` de estado quando aplicável (`aria-expanded`, `aria-selected`, `aria-busy` durante loading).
- [ ] Alvo de toque ≥ 44×44px em contexto mobile.
- [ ] Informação nunca comunicada só por cor (texto/ícone sempre acompanha).

---

## 10. O que este documento explicitamente NÃO decide agora

- Se/quando `.dark` (hoje código morto em `globals.css:45-65`) vira uma feature real ou é removido — decisão de produto, não de design system.
- Migração de `AcaoForm`/`ContratoForm`/`AcordoForm` para react-hook-form — só quando esses arquivos forem tocados por outro motivo.
- Remoção do `@headlessui/react` como dependência morta _hoje_ — vira usado (§6.2), então deixa de estar morto; nenhuma ação necessária além do proposto.
- Branding customizável por tenant (white-label) — §2.1 resolve o acoplamento atual, mas não implementa nenhum mecanismo de tema por tenant; é um pré-requisito arquitetural para essa feature futura, não a feature em si.
