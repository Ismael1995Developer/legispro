# Identificação de processos (cliente + CNJ)

Dois componentes para mostrar um processo em qualquer tela do painel. Dados e nomes dos exemplos são fictícios.

## Regras

- **O cliente vem primeiro; o CNJ é secundário.** Quem se lembra de "Maria Exemplo" não precisa decorar 20 dígitos.
- **Só cliente vinculado ao processo.** O nome vem da API que montou a tela, já dentro do escritório e do escopo (RBAC) de quem vê. O componente não busca nada.
- **Três estados, nunca misturados:**
  - `ok`: há cliente e a pessoa pode vê-lo: mostra o nome;
  - `unlinked`: não há cliente vinculado: **"Cliente não vinculado"**;
  - `restricted`: há cliente, mas a pessoa **não tem `clients:VIEW`** (ou ele está fora do escopo dela): **"Cliente com acesso restrito"**. O nome **não sai do servidor**; o componente nunca mostra nome em `restricted`, mesmo que o chamador o envie por engano.
- **Nunca se deduz o cliente** do nome das partes ou do texto de uma comunicação.
- **Quem decide é o servidor.** Use `visibleClientIds` e `clientAccessOf` (`src/lib/processos/client-visibility.ts`): uma consulta em lote por tela. Exemplos de uso: audiências a confirmar, prazos e audiências do Dashboard e avisos da Central de notificações.
- **Nada de N+1.** Quem monta a lista traz o nome do cliente na mesma consulta (`include`/`select` do processo) ou em uma consulta em lote (exemplo: `attachIdentity` em `src/lib/notificacoes/juridicas.ts`).
- **CNJ sempre por `ProcessNumberCopy`.** Não formate nem renderize o CNJ à mão onde ele possa ser copiado. Em `<select>/<option>`, que não aceita componente, use `formatCnj` (texto).

## `ProcessNumberCopy`

```tsx
import { ProcessNumberCopy } from "@/components/painel/identificacao/ProcessNumberCopy";

<ProcessNumberCopy number="00012340320268260100" />
// 0001234-03.2026.8.26.0100  [copiar]

<ProcessNumberCopy number={p.processNumber} iconOnly />   {/* número já está na tela */}
<ProcessNumberCopy number={p.processNumber} numberClassName="text-xs text-gray-500" />
```

Comportamento: um clique copia o CNJ formatado; o ícone vira check e aparece **Copiado** por 2 s; se a área de transferência recusar, aparece **Não foi possível copiar**. Sem CNJ, não renderiza nada.

- Pode ficar dentro de card clicável, de link ou de card arrastável: o clique, o toque e as teclas do botão não sobem (nem navegam, nem iniciam arraste).
- Teclado: Tab, Enter e Espaço. Leitor de tela: `aria-label` com o número e aviso por `role="status"`. Área de toque de 44 px (botão de 32 px; o ::before amplia a área clicável sem aumentar o ícone).
- Não ponha dentro de `<button>`: botão dentro de botão é HTML inválido. Use `<div role="button" tabIndex={0}>` com Enter/Espaço (ver `AgendaView`).

## `ProcessIdentity`

```tsx
import { ProcessIdentity } from "@/components/painel/identificacao/ProcessIdentity";

<ProcessIdentity clientName="Maria Exemplo" processNumber="00012340320268260100" />
// Maria Exemplo
// 0001234-03.2026.8.26.0100 [copiar]

<ProcessIdentity clientName={null} processNumber="00012340320268260100" />
// Cliente não vinculado
// 0001234-03.2026.8.26.0100 [copiar]

<ProcessIdentity clientName={null} clientAccess="restricted" processNumber="00012340320268260100" />
// Cliente com acesso restrito
// 0001234-03.2026.8.26.0100 [copiar]

<ProcessIdentity clientName="Maria Exemplo" processNumber={null} />
// Maria Exemplo
// Aguardando protocolo           (pendingLabel={null} esconde a linha)

<ProcessIdentity clientName={p.clientName} processNumber={p.processNumber}
  clientSlot={<Link href={`/painel/processos/${p.id}`}>{p.clientName}</Link>} />
```

Para telas que montam a linha à mão, `clientDisplayName(name, access)` devolve o texto certo dos três estados.

## Onde já é usado

Publicações judiciais, Processos identificados, lista e ficha do Processo, ficha do Cliente, Ações (lista, Kanban e detalhe), Agenda (lista, Kanban e detalhe), audiências a confirmar, Dashboard, Central de notificações, Atendimentos, Rentabilidade, Acordos (lista e detalhe), Financeiro (lançamento e resultado do cliente) e Documentos.

## Notificações

O texto gravado do aviso não leva mais o CNJ nem o cliente (eles ficariam desatualizados e fora do RBAC). A leitura anexa `identity` (cliente vinculado e CNJ), em duas consultas para a página inteira, e só para avisos que a pessoa ainda pode ver. Avisos antigos mantêm o texto original.

## Fora do escopo

Não há busca global no painel; a "Pesquisa" é a de satisfação e não exibe CNJ. Seletores de processo (`<select>` nativo e combobox de Financeiro, Acordos, Atendimentos e Documentos) mostram o CNJ só como texto: não se coloca botão dentro de campo de seleção. O botão de copiar fica na tela de detalhe.

## Teste

`identificacao.test.ts` (marcação, acessibilidade, "Cliente não vinculado") e `src/lib/ui/clipboard.test.ts` (API, plano B e falha). O comportamento interativo (2 s, check, teclado, card e link, falha) foi conferido em Chrome real.
