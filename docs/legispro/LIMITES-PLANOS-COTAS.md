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
3. Cada criação consulta o limite gravado e o consumo, dentro de transação com trava
   (`pg_advisory_xact_lock` por escritório e recurso).

Limite efetivo = plano + extras ativos e pagos. Pagamento pendente, recusado, estornado
ou encerrado não gera cota: a LeadForge omite a cota e o LegisPro **fecha** (ausência
nunca vira ilimitado).

## Matriz de recursos

| Recurso          | Chave da ponte    | Unidade            | Consumo contado                                                           | Onde é aplicado                                                                                                         |
| ---------------- | ----------------- | ------------------ | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Usuários         | `users`           | usuários           | vínculo ativo com usuário não `INACTIVE` (convite e suspenso ocupam vaga) | `createUser`, reativação em `updateUser` (`assertUserSeat`)                                                             |
| Processos ativos | `activeProcesses` | processos          | processos fora de `arquivado`/`finalizado`                                | `createProcess`, desarquivar, contrato assinado, importação                                                             |
| Armazenamento    | `storageGb`       | bytes (GB × 1024³) | conteúdo de modelos e documentos gerados (`octet_length`)                 | `createTemplate`, `updateTemplate` (só o acréscimo), `duplicateTemplate`, `generateDocument` (`withStorageReservation`) |
| OABs no DJEN     | `djenOabs`        | OABs               | `MonitoredOab.djenEnabled`                                                | ligar DJEN, cadastro em lote                                                                                            |
| OABs no SIJ      | `sijOabs`         | OABs               | `sijStatus` em `REQUESTED`, `REGISTERED`, `ACTIVE`                        | pedido de ativação                                                                                                      |
| Retroativo SIJ   | `sijRetroMonths`  | meses              | n/a (teto do pedido)                                                      | pedido de ativação                                                                                                      |
| Módulos          | `modules`         | —                  | n/a                                                                       | `assertResourceEnabled` / `isResourceEnabled` por recurso RBAC                                                          |

Consulta centralizada (só leitura): `tenantLimitStatus(tenantId)` em
`src/lib/modules/limits.ts` devolve limite, uso, folga, `over` (consumo acima do teto) e
`blocked` por recurso. As mensagens de limite atingido ficam em
`src/lib/modules/limit-messages.ts`.

### Escritório sem plano gravado (legado)

`entitlements` nulo significa escritório anterior à ponte: sem teto de usuários,
processos e armazenamento, DJEN no teto legado. **É decisão pendente do dono**, não
regressão; o diagnóstico privado lista esses escritórios. JSON presente porém
malformado, ou plano gravado sem a cota, **fecha** (cota 0).

## Consumo excedente (downgrade, extra vencido, plano que acabou)

- Nada é apagado e nenhum usuário é desativado automaticamente.
- Acesso aos registros existentes é preservado.
- Operações que **aumentam** o consumo são recusadas com 403 e a mensagem de
  contratação. Operações que **liberam** capacidade (desativar usuário, arquivar
  processo, excluir ou encolher documento) continuam permitidas.
- Reativar usuário ou desarquivar processo acima do teto é recusado.

## Ponte

- **Fora de ordem:** `syncedAt` mais antigo que o gravado é ignorado (HTTP 200,
  `ignored: "STALE"`). Ponte antiga, sem `syncedAt`, continua aceita.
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

## Limitação conhecida

Em plano **somente leitura** (carência vencida) o LegisPro ainda não tem modo
somente-leitura: a ponte deixa de enviar cota (cria bloqueado para usuários, processos e
documentos), mas cadastros sem cota (clientes, prazos, agenda) seguem possíveis até
existir o modo somente-leitura no LegisPro.
