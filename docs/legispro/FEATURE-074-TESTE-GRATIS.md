# Feature-074 — Teste grátis do LegisPro (espelho)

Plano completo e andamento: `docs/features/Feature-074-teste-legispro.md` no
repositório da LeadForge. A LeadForge decide oferta, teste e cobrança; o
LegisPro aplica e mostra.

## O que mudou aqui

| Etapa | Mudança                                                                                                                                                                                                                                                       |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 074.4 | A landing lê `trialStatus` (`on`/`off`/`unknown`). `unknown` nunca vira "90 dias" nem "sem teste". "Testar grátis por N dias" leva a `{LEADFORGE}/testar?produto=erp_juridico` só com dias confirmados; fora disso, "Ver exemplo de publicação" (`#exemplo`). |
| 074.4 | `Tenant.trialEndsAt` (migration aditiva `20261216120000_tenant_trial_ends_at_074`), gravado pela ponte; o titular vê "Teste grátis até … (horário de Brasília)" no painel inicial.                                                                            |

| 074.5 | Data de nascimento opcional: a declaração de maioridade continua obrigatória (`/painel/completar-cadastro`); a data vira opcional ali, no perfil e num lembrete do painel. Tabela `BirthDatePrompt` (migration aditiva `20261216130000_birth_date_prompt_074`). |

## Lembrete da data de nascimento (074.5)

- **Quando:** só na página inicial do painel, para pessoa (não IA), fora do
  modo suporte, sem data registrada. Primeira vez 48 h depois da ativação ou
  da liberação (término da migration, relógio do servidor), o que vier por
  último; depois 48 h entre uma vez e outra; no máximo 3 vezes (em geral nos
  dias 2, 4 e 6). Perder o dia não acumula; nova sessão, plano ou escritório
  não reiniciam.
- **Respostas:** "Salvar" (validada no servidor: dia civil, bissexto, data
  futura, 18 anos), "Agora não", Esc ou fechar (conta e espera 48 h; na 3ª
  encerra), "Prefiro não informar" (encerra). Salvar pelo perfil também
  encerra. A LeadForge informar `owner.birthDateKnown` encerra sem copiar a
  data.
- **Duas abas:** reserva atômica de 2 min (`UPDATE` condicional); só conta
  como exibido quando a janela apareceu. API:
  `/api/painel/perfil/nascimento/lembrete` (GET lê; POST `reservar`,
  `exibido`, `responder`).
- **Menor de 18:** a data informada depois tem o mesmo tratamento da
  declaração: conta suspensa, dados preservados, `USER_BLOCKED_UNDERAGE` na
  auditoria sem a data. Menor já identificado continua suspenso.

## Privacidade (proposta para revisão jurídica)

- **Finalidade:** calcular a idade da pessoa usuária, como reforço da regra de
  uso só por maiores de 18 anos (ECA Digital). A declaração de maioridade
  continua sendo o requisito de acesso.
- **Necessidade:** a data é opcional. Se a única finalidade for saber se a
  pessoa declara ter 18 anos, a alternativa de menor coleta é guardar só a
  resposta "Sim / Não / Prefiro não informar", sem a data integral. Esta
  entrega mantém a data opcional, como pedido; a troca fica para a revisão.
- **Acesso:** só a própria pessoa vê a data (perfil); correção pelo
  administrador do escritório. A data, a idade e a resposta ao lembrete não
  vão para log, auditoria, pixel ou ferramenta de análise.
- **Retenção:** enquanto a conta existir; o estado do lembrete é apagado com a
  conta (`onDelete: Cascade`).
- **Correção:** a pessoa não troca a data já registrada (Feature-049, regra
  10); pede ao administrador.
- Termos e Política de Privacidade: só proposta de revisão; **nenhuma versão
  nova de aceite** foi criada.

## Contrato da ponte

Campos opcionais do provision: `docs/legispro/MODULOS_POR_PLANO.md`
("Teste grátis (Feature-074 da LeadForge)").

## Testes de integração que já falhavam

Em banco de teste novo (`legispro_test`), 4 testes falham também na `main`,
sem as mudanças desta feature (`FeeConfiguration_kind_check` e afins):
`overview-repository` 41/25, `delete-dependents` (honorário Cascade),
`mt1-cross-tenant` (Attendance cross-tenant), `tenant-isolation` (Role com o
mesmo nome). Fora do escopo desta feature.
