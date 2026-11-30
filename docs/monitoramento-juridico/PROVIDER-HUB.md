# Legal Provider Hub: arquitetura mínima (proposta)

**Estado:** proposta para aprovação, sem código ainda. A matriz de provedores está em [PROVIDERS.md](./PROVIDERS.md).

## Princípios

- **Monólito modular:** a mesma aplicação Next e o mesmo Postgres. Nenhum microsserviço, fila, Valkey, BullMQ ou Grafana novo.
- **Um adaptador por provedor**, todos atrás de um **portão único** (`callProvider`). O portão é o único lugar que decide se a chamada pode acontecer.
- **O SIJ continua o único provedor pago.** O A1 (ingestão central) já é o adaptador dele; nada muda ali.
- **Nada novo nasce ligado:** todo provedor novo começa `DISABLED` ou `PLANNED` e precisa de flag **e** status `ACTIVE`.

## Estrutura

```
src/lib/providers/
  types.ts        descritor, capacidades, status, política jurídica
  registry.ts     catálogo estático dos provedores (o que está em PROVIDERS.md)
  gate.ts         callProvider(): todas as checagens, nesta ordem
  http.ts         fetch com host permitido, timeout, retentativa, teto de tamanho
  health.ts       disponibilidade e disjuntor (circuit breaker) por provedor
  metering.ts     consumo diário agregado (tabela ProviderUsageDaily)
  adapters/
    sij.ts        reaproveita sij/client + central-sync (A1)
    djen.ts       reaproveita djen/client (A2)
    datajud.ts    RESTRICTED: só fixtures sintéticas nos testes
    tpu.ts        importação controlada das tabelas (sem consulta por cadastro)
    brasilapi.ts  CEP (e CNPJ só depois da validação)
```

## Descritor (um por provedor)

```ts
interface ProviderDescriptor {
  id: "sij" | "djen" | "datajud" | "tpu" | "brasilapi";
  paid: boolean;
  status: "ACTIVE" | "PLANNED" | "RESTRICTED" | "UNAVAILABLE" | "DISABLED";
  capabilities: Capability[]; // PUBLICATIONS_BY_OAB, PROCESS_BY_CNJ,
  //                             MOVEMENTS_BY_CNJ, TABLES, ADDRESS_BY_CEP, COMPANY_BY_CNPJ
  legal: {
    commercialUse: "ALLOWED" | "CONTRACT" | "UNCONFIRMED" | "FORBIDDEN";
    mayStore: boolean;
    reference: string; // link para PROVIDERS.md
  };
  flagEnv: string; // ex.: PROVIDER_BRASILAPI=1
  entitlement: string | null; // módulo da LeadForge exigido (ex.: "sij")
  limits: {
    ratePerMinute: number;
    concurrency: number;
    timeoutMs: number;
    retries: number;
  };
  baseUrl: string; // fixo; https; host na allowlist
  inputPolicy: { forbidCpf: boolean; allowedInputs: string[] };
}
```

## Portão: `callProvider(id, capability, input, ctx)`

A chamada só acontece se passar por todas as checagens, nesta ordem:

1. A capacidade existe no descritor.
2. Status `ACTIVE` e flag ligada.
3. `legal.commercialUse` diferente de `FORBIDDEN`. Com `UNCONFIRMED`, só com uma liberação explícita registrada no descritor, nunca por padrão.
4. Escritório com o entitlement exigido. A fonte é sempre a LeadForge, em `Tenant.entitlements`.
5. Política de entrada:
   - CPF **nunca** sai;
   - só os campos permitidos;
   - CNJ, CEP e CNPJ validados antes (dígito verificador).
6. Disjuntor fechado: depois de N falhas seguidas, para por T minutos e responde "indisponível", sem chamar.
7. Limite por minuto (reaproveita `src/lib/rate-limit.ts`) e concorrência por provedor (semáforo em memória, por instância).
8. HTTP:
   - só `https`, para o host do descritor;
   - sem redirecionamento para outro host;
   - timeout e retentativa com backoff (o padrão do `sij/client`);
   - teto de tamanho da resposta;
   - checagem de `content-type`.
9. **Validação da resposta com zod.** Fora do esquema, a resposta é erro, nunca dado parcial.
10. Medição: chamadas, falhas, cache e latência, agregados por dia, provedor e, quando houver, escritório.

**Contra SSRF:** nenhuma URL vem do usuário nem da resposta de outro provedor. O texto que volta é tratado como dado: HTML removido, nunca renderizado cru.

## Origem e consolidação (base do A3)

Cada campo consolidado guarda `{ valor, origem, atualizadoEm }`. As origens possíveis: `MANUAL`, `TENANT_DB`, `SIJ`, `DJEN`, `TPU`, `BRASILAPI`.

- **Precedência:** o valor manual vence. Um provedor só sugere; trocar um valor manual exige confirmação.
- Campo ausente fica "não informado". Nada é inventado.
- **O número da OAB nunca libera conteúdo sigiloso.**

## Dados novos (aditivos, quando o primeiro adaptador novo for implementado)

| Tabela               | Conteúdo                                                                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------- |
| `ProviderUsageDaily` | Chave: provedor, dia, `tenantId?`. Campos: chamadas, falhas, respostas em cache, latência. Só números |
| `ProviderHealth`     | Chave: provedor. Campos: último sucesso, última falha, falhas seguidas, disjuntor aberto até          |
| `TpuItem`            | Chave: tipo e código. Campos: descrição, pai, versão da tabela, importado em. Sem dado pessoal        |

## Contrato para a Gestão SaaS (A6)

`GET /api/platform/providers`, autenticado com `x-platform-secret`. Retorna só números e status, sem conteúdo jurídico, nome ou OAB.

```json
{
  "providers": [
    {
      "id": "sij",
      "status": "ACTIVE",
      "paid": true,
      "enabled": false,
      "health": {
        "available": true,
        "lastSuccessAt": "…",
        "consecutiveFailures": 0
      },
      "usage": {
        "today": { "calls": 2, "failures": 0 },
        "last30d": { "calls": 61 }
      },
      "costPerUnit": null,
      "oabsMonitored": 12,
      "processesFound": 3,
      "lastSyncAt": "…",
      "alerts": ["OAB_CONFLICT"]
    }
  ]
}
```

O custo fica `null` até o contrato do SIJ informar a unidade de cobrança. O LegisPro nunca estima preço.

## Planos

- A LeadForge continua a fonte de todo entitlement.
- Para provedores gratuitos, a proposta é uma lista opcional `entitlements.providers`. Se ela não vier, vale um padrão conservador: só CEP.
- **Nenhuma** quantidade ou preço novo sem aprovação comercial (B2).
- As cotas de usuários, processos, OABs do DJEN e OABs do SIJ continuam separadas e transacionais, como já são.

## Ordem proposta

1. **A3:**
   - `types`, `registry`, `gate` e `http`, com testes;
   - consolidação por CNJ só com fontes locais: banco do escritório e comunicações já recebidas do SIJ e do DJEN;
   - DataJud `RESTRICTED`, fora.
2. **A6:** `metering`, `health` e o contrato acima, sobre o SIJ (A1) e o DJEN.
3. **Cadastro de cliente:** CEP via BrasilAPI atrás de flag; CNPJ só após validação.
4. **TPU:** importação controlada, depois de lidos os termos do SGT.
