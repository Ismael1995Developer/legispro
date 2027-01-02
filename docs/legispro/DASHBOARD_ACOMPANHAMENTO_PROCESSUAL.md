# Dashboard: acompanhamento processual

Bloco da aba **Jurídico** do Dashboard, trazido do sistema da Karine e refeito
para vários escritórios. Dados de `GET /api/painel/dashboard/processual`
(`computeProcessTracking`, em `src/lib/dashboard/processual-repository.ts`).

| Cartão                   | Conta                                                                                 | Tipo    | Exige                        |
| ------------------------ | ------------------------------------------------------------------------------------- | ------- | ---------------------------- |
| Processos ativos         | Processos "Em andamento"                                                              | agora   | `processes`                  |
| Novas publicações        | Publicações importadas no período (`firstSeenAt`)                                     | período | `processes` e SIJ no plano   |
| Publicações a tratar     | Publicações na caixa (`NOVA` ou `VINCULADA`)                                          | agora   | `processes` e SIJ no plano   |
| Movimentações pendentes  | Sugestões de etapa sem decisão                                                        | agora   | `processes`, `actions` e SIJ |
| Movidas automaticamente  | Ações movidas por regra no período e não desfeitas                                    | período | `processes`, `actions` e SIJ |
| Acordos em andamento     | Acordos com parcela em aberto                                                         | agora   | `agreements`                 |
| Parcelas a vencer        | Parcelas em aberto que vencem em 30 dias, hoje incluso                                | agora   | `agreements`                 |
| Sem publicação (90 dias) | Em andamento, cadastrados há mais de 90 dias, sem publicação disponibilizada no prazo | agora   | `processes` e SIJ no plano   |

## Regras

- Tudo é filtrado por `tenantId` e pelo escopo da pessoa (próprio, equipe,
  departamento ou tudo), com os mesmos filtros da caixa e das listas.
- Sem acesso ao recurso, o valor vem `null` e o cartão some.
- As publicações gravadas vêm só do SIJ. O DJEN é consultado na hora e não é
  gravado: sem o SIJ no plano, os cartões de publicação não aparecem, para não
  mostrar todo processo como parado.
- "Sem publicação" só aparece depois da primeira sincronização concluída.
- O filtro de área usa a área do processo; nas sugestões, a área do fluxo da ação.
- O bloco pode ser ocultado em Configurações, em Painel inicial.
- Mover ação ou tratar publicação em outra aba atualiza o Dashboard aberto.
