# Validação dos campos do SIJ (capa, partes, movimentações)

**Contexto:** o fornecedor confirmou **comercialmente** que oferece capa processual, partes, advogados, classe, assunto, valor da causa e movimentações.

**O que temos hoje:**

- O contrato técnico conhecido (OpenAPI 2.0, snapshot de 27/11/2026) tem **um** endpoint: `GET /api/public/cases`, com as comunicações do Diário. O esquema do item não é documentado (SIJ-API-MATRIX, §1).
- Na amostra real de 10/11/2026: `partes` e `destinatarios` vieram vazios; não há valor da causa nem movimentações.

**Regra:** nada é implementado sobre campo que não apareça numa resposta real autorizada. Nenhum endpoint é presumido.

## Pedido ao fornecedor (antes do teste)

1. A documentação dos endpoints de **processo** (capa, partes, assuntos, valor da causa) e de **movimentações**: caminho, parâmetros, paginação, limites e custo por chamada.
2. Se esses dados vêm no próprio `/cases` (campos novos) ou em endpoints separados.
3. O período retroativo efetivamente disponível por OAB (o produto oferece 3 meses).
4. Se a conta da plataforma pode ser usada para vários escritórios clientes (README, pergunta 5).

## Teste controlado (exige autorização)

- **Quem autoriza:** o dono do projeto. Registrar a data e o limite em TESTING.md.
- **Conta e OAB:** só a conta da plataforma, que tem apenas OABs autorizadas. Nenhuma OAB, CNJ ou busca de terceiros.
- **Ferramenta:** `scripts/sij/inspect-fields.ts`.
  - Trava: `SIJ_FIELD_PROBE_AUTHORIZED=1`.
  - No máximo 2 chamadas, `pageSize` 5.
  - Janela curta, definida na execução.
  - Imprime só a estrutura (caminho, tipo e frequência). **Nenhum valor.**
- **Endpoints novos** (depois da documentação do fornecedor): uma sonda equivalente, também só de estrutura e com teto de chamadas.
- **Resultado:** a lista de caminhos vai para o DATA-MAPPING. Só depois disso entram:
  - o schema zod;
  - o mapeamento para o processo, com origem e data;
  - o uso no A3 (cadastro por CNJ) e no A4 (processos encontrados).

## Status

| Campo pedido     | Confirmado comercialmente | Visto em resposta real               | Implementado               |
| ---------------- | ------------------------- | ------------------------------------ | -------------------------- |
| Classe           | Sim                       | Sim (`nomeClasse`, nas comunicações) | Sim (sugestão de cadastro) |
| Órgão / tribunal | —                         | Sim (`nomeOrgao`, `siglaTribunal`)   | Sim                        |
| Advogados (OAB)  | Sim                       | Sim (`advogados[].inscricoesOab`)    | Sim (filtro)               |
| Partes           | Sim                       | **Vazio** na amostra                 | Não                        |
| Assunto          | Sim                       | Não                                  | Não                        |
| Valor da causa   | Sim                       | Não                                  | Não                        |
| Movimentações    | Sim                       | Não                                  | Não                        |
| Capa processual  | Sim                       | Não                                  | Não                        |
