# Limites de plano, cotas e isenções (A5.6)

A LeadForge é a fonte oficial de planos, módulos, extras, isenções e limites. O LegisPro
**não guarda preço nem número de plano**: aplica o que a ponte gravou em
`Tenant.entitlements`. Os números abaixo são exemplos fictícios.

## Fluxo

1. A LeadForge calcula o direito efetivo da organização (plano pago em vigor + extras
   ativos e pagos, ou promoção vigente, ou isenção) e envia `modules`, `limits` e
   `syncedAt` por `POST /api/platform/tenants/:slug/provision` ou
   `PUT /api/platform/tenants/:slug/entitlements`.
2. O LegisPro grava o JSON (`src/lib/modules/bridge-sync.ts`) e **audita** a mudança
   (`AuditLog`, ação `tenant.entitlements.sync`, só módulos e números).
   Recursos avulsos vêm em `features` (hoje só `ai_connect`); ausente = desligado.
3. Cada criação consulta o limite gravado e o consumo, dentro de transação com trava
   (`pg_advisory_xact_lock` por escritório e recurso).

Limite efetivo = plano + extras ativos e pagos. Pagamento pendente, recusado, estornado
ou encerrado não gera cota: a LeadForge omite a cota e o LegisPro **fecha** (ausência
nunca vira ilimitado).

## Matriz de recursos

| Recurso          | Chave da ponte    | Unidade            | Consumo contado                                                          | Onde é aplicado                                                                                                         |
| ---------------- | ----------------- | ------------------ | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Usuários         | `users`           | usuários           | vínculo ativo com pessoa não `INACTIVE` (convite e suspenso ocupam vaga) | `createUser`, reativação em `updateUser` (`assertUserSeat`)                                                             |
| Agentes de IA    | `aiAgents`        | agentes            | agente não `INACTIVE` (revogado libera); não ocupa vaga de usuário       | `createAgent` (`assertAgentSeat`), junto com `ai_connect` ([AGENTES-IA.md](AGENTES-IA.md))                              |
| Processos ativos | `activeProcesses` | processos          | processos fora de `arquivado`/`finalizado`                               | `createProcess`, desarquivar, contrato assinado, importação                                                             |
| Armazenamento    | `storageGb`       | bytes (GB × 1024³) | modelos e documentos gerados, com o snapshot (`octet_length`)            | `createTemplate`, `updateTemplate` (só o acréscimo), `duplicateTemplate`, `generateDocument` (`withStorageReservation`) |
| OABs no DJEN     | `djenOabs`        | OABs               | `MonitoredOab.djenEnabled`                                               | ligar DJEN, cadastro em lote                                                                                            |
| OABs no SIJ      | `sijOabs`         | OABs               | `sijStatus` em `REQUESTED`, `REGISTERED`, `ACTIVE`                       | pedido de ativação                                                                                                      |
| Retroativo SIJ   | `sijRetroMonths`  | meses              | n/a (teto do pedido)                                                     | pedido de ativação                                                                                                      |
| Módulos          | `modules`         | —                  | n/a                                                                      | `assertResourceEnabled` / `isResourceEnabled` por recurso RBAC                                                          |

Consulta centralizada (só leitura): `tenantLimitStatus(tenantId)` em
`src/lib/modules/limits.ts` devolve limite, uso, folga, `over` (consumo acima do teto) e
`blocked` por recurso. As mensagens de limite atingido ficam em
`src/lib/modules/limit-messages.ts`.

### Escritório sem plano gravado (legado) e regularização

`entitlements` nulo significa escritório anterior à ponte. **Nulo não é ilimitado**:
a política de regularização trata esse escritório como não regularizado.

- Política `LEGISPRO_LEGACY_ENTITLEMENTS`: `open` (padrão atual: sem teto de usuários,
  processos e armazenamento; DJEN no teto legado) ou `closed` (cota 0 em usuários,
  processos ativos e armazenamento, DJEN só na OAB inclusa). Em `closed` os dados e a
  consulta são preservados e **nada que aumente consumo** é aceito até a regularização.
- O padrão continua `open` até o impacto ser validado. Para validar, rode (só leitura):
  `npx tsx scripts/planos/diagnostico-legado.ts`. Ele lista cada escritório sem plano e
  o consumo atual. Ligar `closed` é decisão operacional do dono, depois dessa lista.
- Regularizar: `npx tsx scripts/planos/regularizar-legado.ts <arquivo.json>` (simula) e
  `--aplicar` (grava). O arquivo, guardado fora do Git, traz os números que o dono
  decidiu por escritório; o script não inventa nenhum, audita pela mesma rotina da
  ponte e recusa quem já tem plano. Fora de banco local exige `--confirmar=<banco>`.
- A ponte da LeadForge continua sendo a fonte: ao sincronizar, ela substitui qualquer
  regularização manual.
- Agentes de IA não seguem o legado: sem `ai_connect` e `aiAgents` gravados, ficam
  desligados mesmo com a política `open`.
- JSON presente porém malformado, ou plano gravado sem a cota, **fecha** (cota 0).

## Modo somente leitura (backend)

A LeadForge manda `commercialMode: "read_only"` quando nenhum módulo do escritório pode
gravar (carência vencida, assinatura encerrada). O LegisPro guarda `mode` em
`Tenant.entitlements` (mesma gravação, auditoria e ordenação da ponte) e aplica **no
servidor**, em duas camadas (`src/lib/modules/read-only.ts`):

1. `requireTenantPermission`: ação diferente de `VIEW`/`EXPORT` → 403 `TENANT_READ_ONLY`.
2. `resolveTenantContext`: o middleware repassa o método e o caminho (sempre
   sobrescritos; o cliente não os controla). Escrita HTTP fora das exceções → 403, mesmo
   em rotas que não usam `requireTenantPermission`.

Preservado em somente leitura: consulta e exportação; contratação e regularização
(`/api/painel/plano`); segurança da conta (`/api/painel/perfil`: senha, maioridade);
pedido de suporte; preferências pessoais de tela e do Guia; avisos lidos; resposta de
pesquisa; login/logout. Upload de imagem (só exige login) usa
`assertActiveTenantWritable`.

**Site público:** em somente leitura, `POST /api/website/booking` responde 403 com uma
mensagem ao visitante que não fala de plano nem de pagamento; a disponibilidade volta sem
horários; `/api/crm/track` não cria nem enriquece contato (só aceita retirar o consentimento
de marketing). Agendamentos e contatos existentes ficam como estão. O estado vem de
`resolvePublicTenant().readOnly`.

Fora do modo, de propósito: rotas da plataforma (segredo de máquina) e tarefas agendadas.
Publicações dos tribunais e lembretes continuam chegando, para ninguém perder prazo, e as
recorrências financeiras já cadastradas continuam.
Nada é apagado; sair do modo é a ponte voltar a mandar `normal`.

Limite conhecido: em fora de requisição (script, job) não há método a conferir; jobs
internos seguem as cotas, não o modo.

## Armazenamento (auditoria do que é persistido)

Conta como armazenamento do escritório: modelos de documento e documentos gerados
(conteúdo **e** snapshot `data`), atribuídos pelo cliente do documento (com processo e
modelo como reserva) e contados uma vez. **Fora da conta, de propósito:** planilhas de
importação (`var/imports`, temporárias, ~24h), `public/uploads` (imagens do blog e fotos
de perfil: da plataforma/pessoa, compartilhadas) e dados estruturados do banco. Hoje o
sistema não guarda anexos de cliente/processo em disco; se passar a guardar, o tamanho
entra em `usedStorageBytes` com o `tenantId` do dono. A reserva e a gravação ficam na
mesma transação, sob a trava da cota (sem corrida).

## Consumo excedente (downgrade, extra vencido, plano que acabou)

- Nada é apagado e nenhum usuário é desativado automaticamente.
- Acesso aos registros existentes é preservado.
- Operações que **aumentam** o consumo são recusadas com 403 e a mensagem de
  contratação. Operações que **liberam** capacidade (desativar usuário, arquivar
  processo, excluir ou encolher documento) continuam permitidas.
- Reativar usuário ou desarquivar processo acima do teto é recusado.

## Ponte

- **Fora de ordem:** `syncedAt` mais antigo que o gravado é ignorado (HTTP 200,
  `ignored: "STALE"`). Ponte antiga, sem `syncedAt`, continua aceita. `syncedAt` é a
  **revisão** do estado comercial (a LeadForge só a avança quando o estado muda e a
  numera sob trava, junto da leitura do estado), não o horário do reenvio. No `provision`,
  o envio atrasado também não aplica `access`, `hiring` nem reapresenta orientações.
- **Idempotência:** mesmo conteúdo não regrava nem audita de novo; extras repetidos não
  somam (o limite vem calculado pela LeadForge, não incrementado no LegisPro).
- **Concorrência:** gravações do mesmo escritório se serializam por trava.
- **Indisponibilidade da LeadForge:** o modelo é de envio (push). Sem envio, vale o último
  estado confiável gravado: não libera ilimitado e não bloqueia o escritório inteiro.
  Corpo inválido (400) nunca altera o estado gravado.
- **Autenticação:** `x-platform-secret` em tempo constante; sem segredo a rota fica
  desativada (503). O tenant é resolvido pelo `slug` do escritório; produto e assinatura
  são validados na origem (LeadForge).

## Isenções (regra da LeadForge)

- A isenção é um pacote concedido pelo Master (Plus ou Premium) **com os limites do
  pacote**: isenção financeira não é ilimitada.
- Extras só por contratação normal ou concessão específica do Master.
- Isentar quem já paga encerra a assinatura; assinatura real e isenção nunca coexistem
  (`SCOPE_MISMATCH`). Mudar de plano não herda a isenção anterior: o Master concede de novo.
- Concessão, troca, validade e revogação geram `SaasGrantEvent` e evento comercial
  (`saas.exemption_changed`) com o autor.
