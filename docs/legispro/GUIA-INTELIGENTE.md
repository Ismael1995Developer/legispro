# Guia Inteligente

Aprendizado contextual do painel, sem IA paga: um ícone de ajuda com um balão curto que explica o assunto na primeira vez que a pessoa chega a ele.

## O que a pessoa vê

- **Ícone de ajuda** (`?`) ao lado do assunto. Abre e fecha o balão quando a pessoa quiser, por clique, toque, Enter ou Espaço, **sempre**: mesmo depois do "Entendi" e mesmo com as orientações desligadas.
- **Abertura automática, uma vez:** no primeiro hover do mouse, foco por teclado ou foco em um campo da área explicada. Só acontece se as orientações estão ligadas e a pessoa ainda não deu "Entendi".
  - Depois de fechado, o balão **não reabre sozinho** nesta sessão (nem em outra tela).
  - Em celular e tablet não existe hover: abre pelo foco no campo ou ao tocar no ícone.
- **Entendi** fecha o balão e não reapresenta mais, para aquela pessoa, naquele escritório e naquela versão da orientação.
- **Esc** ou **clique fora** fecham sem marcar como entendido.
- **Não bloqueia nada:** o balão não é modal, não escurece a tela e não prende o foco.

## Configurações → Aprendizado

Pessoal (qualquer usuário logado abre; o resto de Configurações é só do administrador). Também acessível pelo link "Gerenciar orientações" do balão.

| Ação                    | Efeito                                                                                                    |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| Orientações automáticas | Liga ou desliga a abertura automática. O ícone de ajuda continua funcionando.                             |
| Reiniciar aprendizado   | Apaga o progresso **da própria pessoa** neste escritório e religa as orientações. Não afeta mais ninguém. |
| Consultar orientações   | Lista todas, por área, com "Entendido" ou "Não visto", e permite reler o texto de cada uma.               |

## Como o progresso é guardado

Tabelas novas (migration aditiva `20261205120000_learning_guide`; a imagem anterior as ignora):

| Tabela                | Chave                                  | Guarda                                                                   |
| --------------------- | -------------------------------------- | ------------------------------------------------------------------------ |
| `LearningProgress`    | escritório, pessoa, orientação, versão | O "Entendi", com o ciclo em que foi dado.                                |
| `LearningPreference`  | escritório, pessoa                     | Orientações automáticas ligadas ou não (sem linha = ligadas).            |
| `TenantLearningState` | escritório                             | O ciclo (`epoch`) do escritório e o motivo e momento do último reinício. |

- **Isolamento:** o escritório e a pessoa vêm sempre da sessão, nunca do corpo da requisição (o corpo com `tenantId` ou `userId` é recusado). Quem participa de dois escritórios tem um progresso em cada.
- **Versão:** subir a versão de uma orientação a reapresenta a quem já tinha entendido a anterior.
- **Servidor valida:** só se grava "Entendi" de orientação que existe no catálogo, com aquela versão.
- **Idempotente:** repetir o "Entendi", inclusive por duplo clique simultâneo, não duplica nada.

## Reinício por nova contratação

O reinício do escritório **sobe o ciclo** (`epoch`): o progresso gravado em ciclo anterior deixa de valer, para todas as pessoas de uma vez. Nada é apagado (fica auditável). A preferência de ligar ou desligar é mantida: quem desligou continua sem as orientações.

**Regra:** só uma **contratação confirmada e identificada pela LeadForge** reinicia o aprendizado. Mudar o acesso de bloqueado para ativo **não** reinicia: isso também acontece quando um pagamento atrasado é regularizado. Sem identificação confiável, ninguém é reiniciado; a pessoa continua podendo reiniciar o próprio aprendizado em Configurações → Aprendizado.

Contrato completo (campo `hiring` da ponte `provision`), regras de negócio e ordem de publicação: no repositório da LeadForge, `docs/features/PONTE-LEGISPRO-CONTRATACAO.md`. Resumo do lado do LegisPro (`lib/aprendizado/hiring.ts`):

```json
{
  "access": "active",
  "hiring": {
    "id": "assinatura-exemplo-0002",
    "confirmedAt": "2026-10-01T12:00:00.000Z"
  }
}
```

| Situação                                                                                                     | Reinicia?                            |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| Sem `hiring` (LeadForge antiga) ou malformado                                                                | Não (ignorado, sem erro)             |
| `hiring` com acesso bloqueado                                                                                | Não                                  |
| Bloqueado → ativo sem `hiring` (regularização)                                                               | **Não**                              |
| Primeira contratação **depois do teste** (confirmada depois da primeira vez visto sem `hiring`)              | **Sim**, uma vez                     |
| Assinatura antiga recebendo `hiring` pela primeira vez (confirmada antes da primeira vez visto sem `hiring`) | Não: só registra                     |
| Escritório que nunca foi visto em teste e já chega contratado                                                | Não: só registra                     |
| Mesmo `id` (renovação, regularização, upgrade, reenvio)                                                      | Não                                  |
| `id` diferente **e** `confirmedAt` mais recente                                                              | **Sim**, uma vez                     |
| `id` diferente e `confirmedAt` igual ou mais antigo                                                          | Não (evento fora de ordem, ignorado) |
| Chamadas simultâneas da mesma nova contratação                                                               | Uma só reinicia                      |
| Reembolso e nova contratação depois                                                                          | Sim (é outra assinatura)             |
| Mudança de módulos ou de limites                                                                             | Não reinicia (ver upgrade abaixo)    |

**Como se distingue a primeira contratação depois do teste de uma assinatura antiga.** Na **primeira** vez que a ponte traz o escritório ativo e sem `hiring`, o LegisPro anota a data (`TenantLearningState.observedWithoutHiringAt`) e não a muda mais. Quando o primeiro `hiring` chega: se foi **confirmado depois** dessa data, o pagamento aconteceu depois do teste e o ciclo sobe uma vez; se foi confirmado **antes** (assinatura que já pagava quando o campo passou a existir) ou o escritório nunca foi visto assim, só registra. Guardar a primeira data, e não a última, evita que um envio atrasado entre o pagamento e o `hiring` impeça o reinício. Vale também para o escritório **isento** que depois contrata: foi visto ativo sem contratação, então a contratação reinicia uma vez. Renovação e regularização mantêm o mesmo `id` e não reiniciam.

O último registro fica em `TenantLearningState.lastHiringId` e `lastHiringAt`. Cada decisão é um único `UPDATE` com a condição na própria consulta, então chamadas concorrentes não reiniciam duas vezes e uma contratação antiga nunca desfaz a mais nova.

### Upgrade: orientações dos novos recursos

Se o `provision` traz um módulo que o escritório **ainda não tinha** (`modules` novo menos `entitlements` anterior), as orientações que dependem dele (`requiresModule` no catálogo, hoje o módulo `sij`) voltam a ser apresentadas a todos. O restante do progresso fica e a preferência de cada pessoa não muda. Reenvio, downgrade e escritório novo não fazem nada. Orientações de recursos que o escritório nunca teve aparecem sozinhas na primeira visita, porque ainda não foram vistas.

## Separado de termos e consentimentos legais

Aprendizado **não é** aceite. Termos obrigatórios, consentimento (LGPD, marketing, maioridade) e ciência de comunicados têm fluxo e registro próprios e **nunca** usam o Guia:

- tabelas diferentes, e nenhum código do Guia lê ou grava esses registros (há teste que confere);
- o balão não bloqueia, não exige resposta e não vale como aceite de nada;
- o texto de uma orientação não pode falar de consentimento, LGPD ou termos (há teste que confere).

## Como adicionar uma orientação em uma funcionalidade nova

1. **Escreva a orientação** em `src/lib/aprendizado/guides.ts`, no fim da lista `GUIDES`:

   ```ts
   {
     key: "financeiro.recorrencias",   // area.assunto, minúsculas; nunca reutilize
     version: 1,
     area: "financeiro",               // uma chave de GUIDE_AREAS
     title: "Como funcionam as recorrências",
     body: [
       "Primeiro parágrafo, curto e direto.",
       "Segundo parágrafo, se precisar.",
     ],
   },
   ```

   - Área nova: acrescente em `GUIDE_AREAS` (o nome aparece em Configurações → Aprendizado).
   - Texto curto, em português do escritório. **Sem "DJEN" ou "SIJ"** (veja `lib/ui/termos-juridicos.ts`). Sem termo legal ou consentimento.

2. **Coloque o ícone** ao lado do assunto, com a chave:

   ```tsx
   import HelpHint from "@/components/guia/HelpHint";

   <HelpHint guide="financeiro.recorrencias" />;

   {
     /* ou envolvendo a área explicada: hover/foco nela também abre */
   }
   <HelpHint guide="financeiro.recorrencias">
     <span>Recorrências</span>
   </HelpHint>;
   ```

   - `placement="end"` alinha o balão à direita do ícone (perto da borda direita da tela).
   - Não ponha o `HelpHint` dentro de outro `<button>` (botão dentro de botão é inválido). Coloque ao lado.
   - O provider (`GuideProvider`) já envolve o painel; não é preciso fazer mais nada.

3. **Reapresentar depois de mudar o texto:** suba `version` (`1` → `2`) mantendo a mesma `key`. Quem tinha entendido a versão 1 volta a ver a 2. Para correções de digitação, **não** suba.

4. **Rode os testes** (`npm test`): `guides.test.ts` confere que a chave é única e bem formada, que toda `<HelpHint guide="…">` das telas existe no catálogo e que **toda orientação do catálogo está em alguma tela** (sem texto órfão). Remover uma tela exige remover a orientação.

### Onde o Guia está hoje

| Área                                   | Orientação                              | Tela                                     |
| -------------------------------------- | --------------------------------------- | ---------------------------------------- |
| Permissões e escopos                   | `permissoes.escopos`                    | Matriz de permissões (cargos e usuários) |
| Departamentos e gestores               | `departamentos.gestores`                | Departamentos                            |
| Responsabilidade de clientes/processos | `responsabilidade.cadastro`             | Formulários de cliente e de processo     |
| Responsabilidade de clientes/processos | `responsabilidade.a-confirmar`          | Filtro de departamento das listas        |
| Distribuição por OAB                   | `oab.distribuicao`                      | Distribuição de cada OAB monitorada      |
| Monitoramento jurídico                 | `monitoramento.processos-identificados` | Comunicações recebidas                   |
| Gestão de ações                        | `acoes.quadro`                          | Título da Gestão de ações                |

## Acessibilidade

- O ícone é um `button` com nome ("Ajuda: …"), `aria-expanded`, `aria-controls` e `aria-haspopup="dialog"`; o desenho é decorativo (`aria-hidden`).
- O balão é `role="dialog"` com `aria-modal="false"` e `aria-labelledby`; fica logo depois do ícone na ordem de leitura, então o Tab chega nele.
- Teclado: Tab chega ao ícone (e abre na primeira vez); Enter/Espaço alternam; Esc fecha e devolve o foco ao ícone.
- Toque: o ícone ganha alvo de 44px; só o mouse conta como hover.
- Os testes cobrem a marcação por renderização no servidor e a lógica de abertura (`hint-state.ts`) como máquina de estados pura. O projeto não usa DOM nos testes; a interação real no navegador deve ser conferida à mão ao integrar uma tela nova.

## Modo suporte e demonstração

Em sessão de suporte (Master) ou demonstração, somente leitura, o Guia não carrega o estado: nada abre sozinho e nada é gravado. O ícone continua abrindo a ajuda à mão.

## Publicação (FORGE)

Ordem entre os sistemas: **LegisPro primeiro, LeadForge depois** (o LegisPro aceita `hiring` e, sem ele, se comporta como antes).

1. `prisma migrate deploy`: só tabelas novas, aditiva.
2. Nada a executar depois (não há backfill: sem linha, tudo está "não visto" e ligado).
3. **Volta:** a imagem anterior ignora as tabelas novas.
