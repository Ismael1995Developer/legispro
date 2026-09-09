# UX Audit — LegisPro Painel (OSS-UX-01)

> Auditoria do estado ATUAL do painel (`src/app/painel/**`, `src/components/painel/**`). Só análise — nenhuma linha de UI foi alterada nesta fase. Cada achado é avaliado contra a régua de produtividade da fase: reduz cliques? melhora leitura? reduz troca de contexto? facilita ação? melhora identificação de prioridade? reduz erro? melhora mobile? melhora acessibilidade? Achados puramente estéticos são marcados como tal e **não priorizados**.

## Metodologia

Inventário mecânico feito por busca direta (Grep/Glob) sobre o código — `local_search`/Ollama (`~/.claude/local-agent/`, ver `CLAUDE.md`) **não estava conectado nesta sessão**; nenhuma chamada `local_*` foi feita. Decisões de design permanecem 100% análise direta, como exigido pela fase independentemente da ferramenta de busca disponível. Consultado também o skill **UI/UX Pro Max** (`.claude/skills/ui-ux-pro-max/`, ver `docs/legispro/oss/UI_UX_PRO_MAX_ADOPTION.md`) — em especial `data/products.csv` (perfis "SaaS (General)", "B2B Service", "CRM & Client Management", "Invoice & Billing Tool"), `data/styles.csv` ("Minimalism & Swiss Style", "Accessible & Ethical", "Data-Dense Dashboard") e `data/ux-guidelines.csv` — para checar as observações abaixo contra convenção de mercado, não como fonte única.

## Resumo executivo

O painel tem uma base sólida em alguns pontos (RBAC granular, nav centralizada, shell responsivo já funcional, Button/Select como início real de design system) e lacunas concretas e recorrentes em outros: **nenhum componente de Tabela ou Modal compartilhado** (cada tela reimplementa do zero), **dois sistemas de cor de marca competindo** dentro do próprio painel, **tipografia herdada do site institucional de UMA cliente específica** (não da LegisPro como produto), e **11 pontos reais de foco invisível** (falha WCAG). Nenhum desses achados exige redesign global — todos são corrigíveis por extração/consolidação incremental, exatamente o escopo desta fase (ver `UX_MIGRATION_PLAN.md`).

---

## Achados — priorizados por impacto de produtividade

### 1. Identidade visual do painel herdada de UM tenant específico, não da LegisPro como produto

**Severidade: Alta (arquitetural, não só estética).**

`tailwind.config.js`/`globals.css` definem `primary`/`primary-dark` como `#8b0000` (vermelho institucional) + `secondary` dourado — a paleta do site de marketing da **Karine Paulino Advocacia**, o tenant original antes do produto virar multi-tenant. O painel ERP usa majoritariamente essa mesma paleta (`bg-primary` 78×, `text-primary` 69×, `ring-primary` 60× em `src/components/painel`), com uma segunda tentativa de separação (`brand-primary`, criada especificamente "para dar ao painel ERP um vermelho institucional forte separado do `danger`" — comentário em `tailwind.config.js:98-100`) usada em só 31 ocorrências — ou seja, a própria tentativa de desacoplar já existe no código, mas nunca foi completada.

**Por que importa**: LegisPro é vendido a múltiplos escritórios de advocacia (multi-tenant). A cor do PRODUTO (chrome do painel: nav, botões primários, foco) não deveria ser a cor de marca de um cliente específico — isso é o tipo de acoplamento que qualquer segundo tenant vai notar de forma estranha (login de outro escritório mostrando o vermelho/dourado de outro cliente).

- Reduz erro? Sim — indiretamente: evita que um tenant confunda "cor do sistema" com "cor da minha marca" quando white-labeling for avaliado no futuro.
- Facilita ação? Neutro para o usuário final hoje; alto para manutenção/escala do produto.

Ver decisão em `LEGISPRO_DESIGN_SYSTEM.md` §2.

### 2. Nenhum componente de Tabela compartilhado

**Severidade: Alta.**

20 arquivos (`ClientesList.tsx`, `ProcessosList.tsx`, `FinanceiroList.tsx`, `AcordosList.tsx`, `UserManager.tsx`, `RoleManager.tsx`, entre outros) reimplementam a mesma receita de classes (`<table className="w-full text-sm">` → `<thead className="bg-gray-50 text-gray-500">` → `<tbody className="divide-y divide-gray-100">`) copiada arquivo a arquivo. Nenhuma delas trata overflow em mobile — a diretriz #71 do UUPM (`ux-guidelines.csv`, severidade Medium: "Tables can overflow on mobile... Use horizontal scroll or card layout") não é seguida em nenhuma: são `<table>` cru, sem `overflow-x-auto`.

- Reduz cliques? Não diretamente.
- Reduz erro? **Sim, significativamente** — hoje, corrigir um bug visual de tabela (ex.: alinhamento de coluna numérica, hover state, paginação) exige editar até 20 arquivos manualmente; um `<Table>` compartilhado corrige uma vez, propaga para todas.
- Melhora mobile? **Sim** — nenhuma tela de lista hoje é utilizável em mobile sem scroll horizontal do navegador inteiro (não contido).

### 3. Nenhum componente de Modal/Drawer acessível

**Severidade: Alta (acessibilidade real, não estética).**

13 arquivos usam `fixed inset-0` para overlay+conteúdo (modais de evento de agenda, gerenciadores de usuário/cargo/departamento, detalhe de acordo). Nenhum usa `ReactDOM.createPortal`. **Só 1 dos 13** (`ReminderPopup.tsx`) tem `role="dialog"`/`aria-modal`. `@headlessui/react` está instalado (teria `Dialog` acessível pronto) mas **tem zero imports em todo o `src`** — dependência morta.

- Melhora acessibilidade? Diretamente — usuário de teclado/leitor de tela hoje não recebe foco preso no modal nem é anunciado que um diálogo abriu, em 12 dos 13 casos.
- Reduz erro? Sim — um usuário de teclado pode interagir "por trás" do modal sem perceber (sem focus trap).

### 4. Dois sistemas de Kanban paralelos, sem abstração compartilhada

**Severidade: Média.**

`AcoesBoard.tsx` (quadro de Ações, usado standalone e embutido em `ClienteDetail`) e `agenda/KanbanBoard.tsx` (view do módulo Agenda/CRM) implementam drag-and-drop, colunas e cards de forma totalmente independente — ambos sobre `@dnd-kit/core`, mas com lógica de cor de estágio/prioridade duplicada e divergente (`AcoesBoard.tsx:36-53` define seu próprio `stageClass`/`priorityClass`, sem relação com `DEADLINE_META` do dashboard nem com o token `brand-primary`).

- Reduz erro? Sim — bug de drag-and-drop corrigido num board não se propaga ao outro.
- Melhora identificação de prioridade? Sim, indiretamente — hoje o mesmo conceito ("urgente"/"atrasado") pode ter cores diferentes em telas diferentes.

### 5. Componentes de UI existentes mas não adotados pelo painel (dívida silenciosa)

**Severidade: Média.**

`Card`, `Badge`, `Input`, `Textarea` existem em `src/components/ui/` mas **o painel não usa nenhum deles** (Card: 0 usos no painel de 16 totais; Badge: 0 de 1 total; Input: 0 de 1 total). O painel reimplementa badges de status como `<span>` inline por arquivo, e formulários usam `<input>` cru com uma `inputClass` string repetida por arquivo (`AcaoForm.tsx:18`, `AcoesBoard.tsx:35`, mesma receita, copiada). `MaskedInputRHF.tsx` tem **zero imports** — morto.

- Reduz erro? Sim — mudar o estilo de um badge de status hoje exige achar e editar cada `<span>` manualmente; um `<Badge>` real corrige uma vez.
- Puramente estético? Não — é dívida de manutenção real (tempo de mudança futura), mesmo que hoje não afete o usuário final.

### 6. Tipografia do painel não foi escolhida para o painel

**Severidade: Média.**

Fontes carregadas via `@font-face` manual (`src/styles/fonts.css`, sem `next/font`): **Lato** (`font-sans`, padrão global), **Lora** (blog/prosa), **Nunito** forçada em `h1`-`h6` via `!important` (`globals.css:1284-1293`) — as três escolhidas para o site institucional/blog da Karine Paulino Advocacia, nunca reavaliadas para o painel (uma ferramenta densa em dados, tabelas e números). Nenhuma delas tem otimização para _tabular figures_ (alinhamento de dígitos em coluna, crítico no módulo Financeiro).

- Melhora leitura? Diretamente relevante — fonte inadequada para tabelas densas prejudica leitura numérica no Financeiro/Dashboard.
- Puramente estético? Parcialmente — mas a parte "tabular figures para números" é funcional, não só estética.

### 7. `globals.css` como camada de remendo de contraste, não sistema de tokens

**Severidade: Média (sintoma de causa raiz).**

1620 linhas, das quais a maior parte (`globals.css:68-1620`) é `!important` corrigindo contraste específico de classes utilitárias já usadas em algum lugar (`.text-red-600` redefinido mais escuro, `.bg-gray-50` virando `@apply bg-gray-100`, texto branco forçado sobre fundos vermelhos específicos). Medido: `text-gray-500` (241 usos) tem contraste **4,83:1** contra branco — passa AA (4.5:1) por pouco, falha AAA (7:1) — provavelmente a origem de parte dos remendos.

- Isto não é um achado sobre um componente específico — é a evidência de que faltam tokens semânticos disciplinados (ver §6 do Design System). Corrigir a causa (tokens corretos desde o início) elimina a necessidade estrutural desses remendos avulsos.

### 8. Foco de teclado invisível em 11 pontos

**Severidade: Alta (WCAG).**

`focus:outline-none` sem `ring`/borda substituta em 11 ocorrências, incluindo campos de busca (`AdversePartyPicker.tsx:138`, `AtendimentoWizard.tsx:441`), editor de post (`PostEditor.tsx:333`) e itens de menu dropdown (`UserMenu.tsx:185,196,215` — só muda `background-color` no foco, não suficiente como indicador segundo WCAG 2.4.7). Existe um fallback global (`*:focus-visible { outline: 2px solid #8b0000 }`, `globals.css:149-152`), mas a maior especificidade de `focus:outline-none:focus` do Tailwind o suprime nesses pontos.

- Melhora acessibilidade? Diretamente — usuário de teclado não vê onde está em 11 pontos reais da interface.

### 9. Estados de loading inconsistentes, sem convenção única

**Severidade: Baixa/Média.**

Padrão dominante real: `Loader2` (lucide) + `animate-spin` inline (47 arquivos/120 ocorrências) — não o componente compartilhado `ui/Loading.tsx` (só 3 usos). Skeleton (`animate-pulse`) existe em só 2 arquivos (`DashboardHome.tsx`, `AcordosList.tsx`); o resto da aplicação troca a tela inteira por um spinner central durante o carregamento, mesmo em listas onde um skeleton preservaria o layout (reduz "salto" de conteúdo — diretriz UUPM #19, "Content Jumping", severidade High).

- Reduz troca de contexto? Sim — skeleton mantém o usuário orientado sobre onde o conteúdo vai aparecer; um spinner central some com toda a referência visual.

### 10. "Meu Dia" não existe — é tela nova, não redesign

> Nota (CONS-05, consolidação): esta seção preserva o nome de trabalho original ("Meu Dia") porque é assim que a lacuna foi encontrada e documentada no momento desta auditoria — referência histórica, não o nome atual. A decisão de produto que se seguiu renomeou a funcionalidade para **Focus** (ver `docs/legispro/adr/ADR-0003-focus-vs-dashboard.md`); toda documentação de proposta/especificação já usa o nome novo.

Não há rota, componente ou item de nav com esse nome ou equivalente (busca exaustiva, zero ocorrências). O mais próximo é o Dashboard atual (`DashboardHome.tsx`, 726 linhas — cartões executivos, gráficos de receita, comercial, estimativa trimestral: visão **gerencial/analítica**, não uma visão de **"o que eu preciso fazer hoje"** pessoal) e a view "Lista" da Agenda (agrupada por dia). Nenhuma tela hoje responde à pergunta "o que eu, especificamente, preciso fazer agora" de forma direta e única — é composta manualmente pelo usuário navegando Agenda + Processos + Lembretes separadamente.

- Reduz troca de contexto? Esta é a motivação central da tela nova — ver proposta em `UX_MIGRATION_PLAN.md`.

### 11. Ausência de `loading.tsx`/`error.tsx`/`not-found.tsx` do App Router

**Severidade: Baixa.** Nenhuma rota sob `src/app/painel/(protected)/` usa as convenções nativas do Next.js App Router para estado de carregamento/erro — tudo é feito manualmente via `useState` dentro de client components. Isso significa perder a transição instantânea de loading que o framework dá de graça (o usuário vê a página anterior "congelada" até o client component montar e disparar seu próprio fetch, em vez de um esqueleto imediato do framework).

---

## O que já está bem (não mexer sem necessidade)

- **RBAC/nav centralizada**: `PanelNav.tsx` já resolve visibilidade por permissão de forma correta e única — não duplicado por tela.
- **Shell responsivo já funcional**: colapsar sidebar (persistido em cookie + localStorage, SSR-aware), drawer mobile com Escape/backdrop/scroll-lock — comportamento correto já implementado, só falta generalizar o MESMO padrão de "overlay acessível" para os modais de conteúdo (achado #3).
- **Button/Select (CVA)**: bem desenhados, com variantes claras, boa adoção (44 e 34 arquivos respectivamente) — a base certa para expandir, não substituir.
- **Convenção de cor de status já emergente e correta**: mesmo sem token formal, o uso real já converge para emerald=sucesso/pago, amber=aviso/pendente, red=perigo/urgente — exatamente a convenção que o perfil "Data-Dense Dashboard" do UUPM recomenda (verde `#22C55E`, âmbar `#F59E0B`, vermelho `#EF4444`). Formalizar isso em tokens é baixo risco porque **já é o que o time faz na prática**.
- **Zero `<div onClick>` sem role/tabIndex, zero `<img>` sem alt no painel** — não é um projeto com problemas básicos de semântica; os problemas reais são mais sutis (foco, diálogos, contraste limítrofe).
- **`CurrencyInput` reusado de forma consistente** (8 arquivos) — mostra que consolidação de componente já acontece organicamente quando o ganho é claro.
