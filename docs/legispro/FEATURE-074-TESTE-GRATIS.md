# Feature-074 — Teste grátis do LegisPro (espelho)

Plano completo e andamento: `docs/features/Feature-074-teste-legispro.md` no
repositório da LeadForge. A LeadForge decide oferta, teste e cobrança; o
LegisPro aplica e mostra.

## O que mudou aqui

| Etapa | Mudança                                                                                                                                                                                                                                                         |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 074.4 | A landing lê `trialStatus` (`on`/`off`/`unknown`). `unknown` nunca vira "90 dias" nem "sem teste". "Testar grátis por N dias" leva a `{LEADFORGE}/testar?produto=erp_juridico` só com dias confirmados; fora disso, "Ver exemplo de publicação" (`#exemplo`).   |
| 074.4 | `Tenant.trialEndsAt` (migration aditiva `20261216120000_tenant_trial_ends_at_074`), gravado pela ponte; o titular vê "Teste grátis até … (horário de Brasília)" no painel inicial.                                                                              |
| 074.5 | Data de nascimento opcional: a declaração de maioridade continua obrigatória (`/painel/completar-cadastro`); a data vira opcional ali, no perfil e num lembrete do painel. Tabela `BirthDatePrompt` (migration aditiva `20261216130000_birth_date_prompt_074`). |

| 074.5 | Correção achada no aceite pelo navegador: o esquema do `POST /api/painel/perfil/nascimento/lembrete` tinha dois ramos `op: "responder"` e o `discriminatedUnion` recusava no parse (500 em toda reserva). Um ramo só, com a data exigida em "salvar"; teste da rota com o esquema real. Também no aceite: o lembrete não abre por cima de outra janela modal (configuração inicial, permissões do navegador); sem exibição nada é consumido e a pergunta fica para o próximo uso (`hasOtherOpenModal`, já usado pelas permissões). |
| 074.7 | Cartão "Analisar uma publicação" no painel inicial: "Usar exemplo fictício" primeiro (sem OAB nem fornecedor), "Consultar minhas publicações" só com fonte habilitada e permissão (sem OAB, só o administrador é levado a informar OAB e UF), e "Analisar um texto". Análise no navegador (`src/lib/publicacoes/first-analysis.ts`), sem salvar nem enviar o texto. "Prazo a conferir" sempre com a data em branco. "Conferir e criar tarefa": no exemplo, confirmação que não grava nada; no texto real, `/painel/acoes/novo?origem=publicacao&sugestao=<chave>` (só a chave na URL) e a pessoa escolhe processo, responsável e data. |
| 074.8 | DJEN com estado da consulta (`sem_configuracao`, `sem_resultados`, `atualizado`, `parcial`, `indisponivel`, `limite`), fonte, período e última consulta bem-sucedida; uma página por OAB; 429 respeita `Retry-After`; falha mantém o último resultado válido da OAB, marcado como defasado (memória do processo, chave começa pelo escritório). Sigilo: texto do DJEN e da caixa não vai ao navegador ("Conteúdo restrito. Consulte o tribunal com seu acesso autorizado."), e a IA recusa comunicação classificada como sigilosa. |
| 074.9 | Planos: "Monitoramento de processos pela OAB" só quando a oferta declara (`oabMonitoring` da LeadForge; de LeadForge antiga, o módulo do fornecedor publicado no pacote). Acabou a dedução pela presença de "Processos" e pelo código do plano. A marca do fornecedor não aparece. Extra com `onSale: false` não é anunciado. |
| 074.10 | `FirstValueEvent` (migration aditiva `20261216140000_first_value_event_074`): primeira análise e primeira tarefa confirmada por escritório, separando exemplo (`exemplo`) de uso real (`usuario`). Sem pessoa, texto, CNJ ou OAB; suporte e administradores da plataforma não contam. `countFirstValue` dá o relatório. |
| 074.11 | Entrada do titular pela LeadForge com a senha provisória da ponte (decisão do dono, 2026-12-16): `/api/platform/owner/enter` grava a marca `lp_owner_setpw` (HMAC, httpOnly, 15 min, mesmo usuário) e `/painel/trocar-senha` vira "Defina sua senha", sem a senha atual. `POST /api/painel/perfil/senha` sem `currentPassword` só passa com a marca e `mustChangePassword`; `setOwnPasswordAfterOwnerEntry` encerra as outras sessões, fecha links de definir senha abertos e audita `PASSWORD_SET_OWNER_ENTRY`. Login comum e senha temporária dada por administrador seguem pedindo a senha atual. |

## Primeira publicação (074.7)

- Texto do exemplo: "Vara Cível de Exemplo. Intime-se a parte autora para se
  manifestar sobre os documentos juntados." Sem pessoa, processo ou tribunal
  reais.
- Só aparece o que está no texto, com o trecho de onde saiu: CNJ (com dígito
  verificador válido), tribunal pelo próprio número, órgão, classe, tipo de
  comunicação, datas citadas, audiência indicada e valores (extratores
  existentes). Nada vira prazo nem registro sem uma pessoa conferir e salvar.
- Sugestões possíveis, sempre "Conferir…": documentos juntados,
  especificação de provas, laudo pericial, cálculos, audiência indicada. Sem
  base no texto, não há sugestão.

## Fontes (074.8)

A matriz (`docs/monitoramento-juridico/PROVIDERS.md`) continua valendo. O uso
do DJEN não foi ampliado (mesma consulta, uma página por OAB, menos chamadas
com o 429). DataJud fica fora. Pendente: Swagger do DJEN para recorte por
período e retomada incremental; decisão jurídica sobre os termos.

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

## Privacidade

Aprovada pelo dono em 2026-12-16 como está: data opcional e declaração
de maioridade obrigatória, sem nova versão de aceite de Termos e Privacidade.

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

`tenant-admin-real` (Fase 1.2B) depende da ordem dos arquivos: exige os dados
do backfill da Fase 1.1 no banco (`scripts/legispro-migration/backfill-karine-tenant.ts`)
e, em banco novo, para na pré-condição sem executar nenhum caso.
