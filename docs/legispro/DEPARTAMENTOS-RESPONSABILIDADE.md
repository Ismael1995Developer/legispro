# Departamentos e responsabilidade (A5.1A)

## O que existe

- **Departamento principal:** todo escritório tem exatamente um.
  - O índice único parcial `Department_one_primary_per_tenant` impede dois.
  - `ensurePrimaryDepartment` garante que exista um: cria "Geral" só quando falta e nunca mexe nos departamentos existentes.
  - Escritório novo já nasce com ele (`provisionTenant`).
- **Clientes e processos:**
  - departamento responsável (`departmentId`): obrigatório em todo cadastro novo, por qualquer caminho (tela, importação, conversão de lead ou agendamento, A3 e A4);
  - usuário responsável (`responsibleLawyerId`): opcional, como antes.
- **Origem do departamento** (`departmentSource`):

| Origem        | Quando                                                    | Abre o escopo DEPARTMENT?     |
| ------------- | --------------------------------------------------------- | ----------------------------- |
| `MANUAL`      | Uma pessoa escolheu (cadastro, transferência, realocação) | Sim                           |
| `RESPONSAVEL` | Backfill: departamento principal do responsável           | Sim (já via pelo responsável) |
| `PRINCIPAL`   | Backfill: sem vínculo identificável                       | **Não**                       |

## RBAC: o que muda

- **Escopo DEPARTMENT de clientes e processos:** o registro entra pelo responsável colega (regra de sempre) **ou** pelo departamento responsável, se for um dos departamentos da pessoa e a origem não for `PRINCIPAL`.
  - Documentos herdam o escopo do processo.
  - As notificações da A5 também seguem esse escopo.
- **Escopo novo `SUBORDINATES` ("Minha equipe"):** o próprio usuário e quem está abaixo dele pela cadeia `User.managerId`, diretos e indiretos, até 10 níveis.
  - Vale para todo recurso escopado, pelo campo de dono.
  - Nenhum cargo o recebe por padrão.
- **Contexto de escopo único:** `scopeContextFor` substituiu as 18 montagens manuais.
  - Um escopo sem dado no contexto cai para "só o próprio".
  - A lista de lembretes deixou de tratar valor desconhecido como "sem filtro".
- **Filtros de escopo combinados por `AND`:** a busca por texto (`where.OR`) não apaga mais o escopo da lista de clientes.
- **Transferência (individual ou em lote, até 200):**
  - exige `EDIT` no recurso e escopo sobre cada registro antes da troca;
  - lote é tudo ou nada;
  - o destino é validado: departamento ativo do escritório, e responsável ativo, do escritório e com `VIEW` no recurso;
  - cada registro gera auditoria `CLIENT_TRANSFERRED` ou `PROCESS_TRANSFERRED`, com o antes e o depois;
  - trocar o departamento do cliente não move os processos dele.
- **Departamentos:**
  - o principal não pode ser desativado nem excluído;
  - departamento com clientes ou processos só é excluído com `?realocarPara=`, e só por quem edita todos os clientes e processos (administrador ou `EDIT` com escopo "Todos");
  - a realocação fica na auditoria (`DEPARTMENT_REALLOCATED`).
- **Exportação:**
  - por módulo: só o que a pessoa vê (`VIEW` e escopo), inclusive quando a tela manda ids. Antes bastava ser da equipe para exportar a base inteira;
  - a exportação completa ficou para quem vê tudo.
- **Não muda:**
  - nenhum cargo ganhou permissão;
  - o administrador continua vendo tudo;
  - as restrições financeiras e de sigilo seguem como estavam.

## Migração em fases

1. **Colunas novas, compatíveis:** migration `20261203120000_department_responsibility`.
   - Só colunas nulas, ou `isPrimary` com padrão `false`, índices e CHECKs.
   - A imagem anterior continua funcionando (rollback de imagem): ela ignora as colunas.
2. **Identificar vínculos:** responsável existente → departamento principal dele, só se for ativo e do mesmo escritório.
3. **Principal só onde falta:** `ensurePrimaryDepartment` por escritório.
4. **Preencher só o que é nulo:**
   - com vínculo → `RESPONSAVEL`;
   - sem vínculo → principal com origem `PRINCIPAL`, que não amplia a visibilidade de ninguém.
   - Responsáveis existentes não mudam.
5. **Validar por escritório:** `validateTenantResponsibility` exige:
   - um principal;
   - zero cliente ou processo sem departamento;
   - zero vínculo com departamento de outro escritório.
6. **Tornar obrigatório no banco:** `NOT NULL` em migration própria, **só depois** de a fase 5 passar em produção e de a imagem anterior deixar de ser alvo de rollback. Até lá, a obrigatoriedade é da aplicação.

### Execução

```
# conferir (não grava)
npx tsx scripts/organizacao/backfill-departamentos.ts
# gravar (idempotente; repetir não muda nada)
npx tsx scripts/organizacao/backfill-departamentos.ts --aplicar
```

- Fora de banco local, o script exige `--confirmar=<nome do banco>`.
- A execução em produção é da FORGE.
- O script imprime só contagens por escritório.

## Pendências conhecidas

- **Exportação com `EXPORT`:** nenhum cargo padrão concede `EXPORT`. Exigir essa permissão bloquearia quem exporta hoje, então ficou só o escopo. A decisão é de produto.
- **Painel inicial:** os contadores e as listas de próximos prazos e audiências são do escritório inteiro para quem tem `dashboard:VIEW`. Isso é anterior a esta entrega e envolve prazos, audiências e leads.
- **Caixa de publicações e "Processos identificados":** listam o escritório inteiro para `processes:VIEW`.
  - Comunicação sem processo ainda não tem dono.
  - A A5.1B (OAB → departamento) dá a base para restringir.
- **Widget do DJEN** (`/api/painel/publicacoes`): exige só login. Anterior a esta entrega.
- **Ações vinculadas a processo:** seguem o escopo próprio (`LegalAction.responsibleId`). O escopo do processo entra na A5.1B/C.
- **`NOT NULL`:** fase 6 do plano acima.
