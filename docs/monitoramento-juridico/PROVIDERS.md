# Matriz de provedores (Legal Provider Hub)

**Atualizada em 27/11/2026.**

**Regras desta matriz:**

- Acesso gratuito **não** é autorização de uso comercial.
- Só entra em produção o que tiver viabilidade técnica **e** jurídica comprovada.
- O que não foi confirmado na fonte oficial está marcado como **não confirmado**.

**Como a pesquisa foi feita:**

- Busca na web; nenhuma chamada às APIs e nenhum dado real.
- As páginas do CNJ (`datajud-wiki.cnj.jus.br`, `atos.cnj.jus.br`, `cnj.jus.br/sgt`, `comunicaapi.pje.jus.br`) **recusaram** a leitura automatizada (HTTP 403). Esse bloqueio não foi contornado.
- Os pontos marcados "a ler" precisam de leitura humana do texto oficial.

**Status possíveis:**

- `ACTIVE`: em uso.
- `PLANNED`: viável, a implementar sob as condições indicadas.
- `RESTRICTED`: há restrição jurídica; não usar dados reais.
- `UNAVAILABLE`: sem API oficial documentada.
- `DISABLED`: existe, mas está desligado por decisão.

## Resumo

| Provedor                         | Dados                                                    | Pago?                     | Uso comercial                                                      | Status                                                     |
| -------------------------------- | -------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------- |
| **SIJ** (fornecedor contratado)  | Comunicações do Diário por OAB da conta                  | **Sim** (único pago)      | Por contrato; compartilhar a conta entre escritórios **a validar** | `ACTIVE` (ingestão central atrás da flag, desligada)       |
| **DJEN** (Comunica PJe, CNJ)     | Comunicações processuais por OAB, processo, tribunal     | Não                       | **Não confirmado** (termos não localizados)                        | `ACTIVE` (já em uso), validação jurídica pendente          |
| **DataJud** (API Pública, CNJ)   | Metadados e movimentações de processos públicos, por CNJ | Não                       | **Vedado** (Portaria 374/2026)                                     | `RESTRICTED`                                               |
| **TPU / SGT** (CNJ)              | Tabelas de classes, assuntos e movimentos                | Não                       | Não confirmado; dado de referência, sem dado pessoal               | `PLANNED`                                                  |
| **BrasilAPI**                    | CEP e CNPJ (entre outros)                                | Não (projeto comunitário) | Não confirmado; sem SLA                                            | `PLANNED` (só CEP agora; CNPJ condicionado)                |
| **IBGE Localidades**             | UFs e municípios                                         | Não                       | Dado público de referência                                         | `ACTIVE` (já embutido em `src/data/br-locations.ts`)       |
| APIs próprias de tribunais       | Variam (consulta processual, dados abertos)              | Variam                    | Variam por tribunal                                                | `UNAVAILABLE` (não avaliadas uma a uma)                    |
| Cadastro Nacional dos Advogados  | Validação de inscrição na OAB                            | Não                       | —                                                                  | `UNAVAILABLE` (sem API documentada; não contornar CAPTCHA) |
| Calendários judiciais (feriados) | Suspensões de prazo e feriados forenses                  | —                         | —                                                                  | `UNAVAILABLE` (sem API nacional localizada)                |

## Detalhe por provedor

### SIJ: fornecedor pago (único)

| Campo               | Valor                                                                                                                                                 |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Documentação        | OpenAPI público (snapshot em [`sij-openapi-2.0.snapshot.json`](./sij-openapi-2.0.snapshot.json)); análise em [SIJ-API-MATRIX.md](./SIJ-API-MATRIX.md) |
| Dados               | Comunicações do Diário (intimações, citações, distribuições) das OABs cadastradas na conta                                                            |
| Autenticação        | Token da conta (`X-API-Token`), da plataforma                                                                                                         |
| Limites, SLA, preço | **Não documentados**. Perguntas ao fornecedor no README                                                                                               |
| LGPD                | Texto de comunicação com nomes de partes; fica no escritório e na área de preparação (120 dias)                                                       |
| Status              | `ACTIVE`. A ingestão central (A1) fica **desligada** até a validação contratual e operacional. Nenhuma OAB é ativada sem a confirmação do fornecedor  |

### DJEN: Comunica PJe (CNJ)

| Campo         | Valor                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Documentação  | Portal [comunica.pje.jus.br](https://comunica.pje.jus.br/); API em `comunicaapi.pje.jus.br/api/v1/comunicacao` (Swagger **a ler**: 403 para leitura automatizada); [página do CNJ](https://www.cnj.jus.br/programas-e-acoes/processo-judicial-eletronico-pje/comunicacoes-processuais/)                                                                                                                                                              |
| Dados         | Comunicações processuais. O portal filtra por tribunal, órgão, meio, período, processo, partes, advogado, **número e UF da OAB**                                                                                                                                                                                                                                                                                                                     |
| Autenticação  | Consulta pública, sem token (como a integração atual usa)                                                                                                                                                                                                                                                                                                                                                                                            |
| Paginação     | A integração atual busca só as mais recentes por OAB. Parâmetros de página e teto **não confirmados** na documentação oficial                                                                                                                                                                                                                                                                                                                        |
| Incremental   | Por período de disponibilização. Viável, mas precisa do Swagger para fixar os nomes dos parâmetros                                                                                                                                                                                                                                                                                                                                                   |
| Limites, SLA  | **Não confirmados**                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Uso comercial | **Não confirmado.** A Resolução CNJ 455/2022 trata do DJEN e do Domicílio Judicial Eletrônico ([ato 4509](https://atos.cnj.jus.br/atos/detalhar/4509), **a ler**)                                                                                                                                                                                                                                                                                    |
| LGPD          | Mesmo perfil do SIJ                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Feature-074.8 | (16/12/2026) Estado da consulta na tela: sem configuração, sem resultados, atualizado, parcial, indisponível e limite. Uma página por OAB (no máx. 50 itens); `count` maior que a página = cobertura parcial. HTTP 429 respeita `Retry-After` (padrão 60 s, teto 15 min). Falha mantém o último resultado válido da OAB, marcado como defasado. Texto com sigilo não é exibido. **Uso não ampliado**: nenhum parâmetro novo, nenhuma consulta a mais |
| Status        | `ACTIVE` (já em produção). MJ-004 corrigido: sem OAB do escritório, nenhuma consulta. Pendente: confirmação jurídica dos termos e dos limites antes de ampliar o uso (incremental, volume)                                                                                                                                                                                                                                                           |

### DataJud: API Pública (CNJ)

| Campo         | Valor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Documentação  | [Wiki](https://datajud-wiki.cnj.jus.br/api-publica/) (a ler); [página do CNJ](https://www.cnj.jus.br/sistemas/datajud/api-publica/); [tutorial](https://www.cnj.jus.br/wp-content/uploads/2023/05/tutorial-api-publica-datajud-beta.pdf); termos [V1.1](https://formularios.cnj.jus.br/wp-content/uploads/2023/05/Termos-de-uso-api-publica-V1.1.pdf) e [V1.2](https://formularios.cnj.jus.br/wp-content/uploads/2023/11/Termos-de-uso-api-publica-V1.2.pdf)                                                                                                                                                                         |
| Dados         | "Metadados dos processos públicos dos tribunais" (texto do CNJ): classe, assuntos, órgão julgador, datas e movimentações, por número CNJ                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Técnica       | Elasticsearch, um índice por tribunal (`api-publica.datajud.cnj.jus.br/api_publica_<tribunal>/_search`), chave pública no cabeçalho `Authorization: APIKey …` ("a chave poderá ser alterada pelo CNJ a qualquer momento"); paginação por `search_after`                                                                                                                                                                                                                                                                                                                                                                              |
| Limites       | Os termos dizem que o CNJ "se reserva o direito de limitar o número de requisições por usuário ou por chave de API a qualquer momento, sem aviso prévio"                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Uso comercial | **Vedado.** A Portaria Presidência CNJ nº 374, de 14/08/2026, altera a Portaria 160/2020 (envio de dados ao DataJud e acesso público via API). Pelo texto reproduzido, os dados são fornecidos "exclusivamente para fins legais, não comerciais e autorizados", e "é vedada a modificação, distribuição, venda ou qualquer tipo de exploração comercial dos dados disponibilizados" ([PDF no atos.cnj](https://atos.cnj.jus.br/files/original144713202608196a85c1f168ce3.pdf); [compilado](https://atos.cnj.jus.br/files/compilado150115202608196a85c53b90432.pdf); **a numeração dos artigos deve ser conferida no texto oficial**) |
| LGPD          | Metadados de processo público; ainda assim, dado pessoal indireto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Status        | **`RESTRICTED`**. Nenhum dado real, nenhum armazenamento, desligado no SaaS comercial. Só o adaptador com fixtures sintéticas, se for preciso para a arquitetura. Reavaliar só com autorização aplicável (por exemplo, convênio ou autorização do CNJ)                                                                                                                                                                                                                                                                                                                                                                               |

### TPU: Tabelas Processuais Unificadas (SGT/CNJ)

| Campo         | Valor                                                                                                                                                                                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Documentação  | [infWebService](https://www.cnj.jus.br/sgt/infWebService.php) (a ler); [manual do WebService](https://www.cnj.jus.br/wp-content/uploads/2013/09/SGT%20-%20WebService.pdf); [serviços do CNJ](https://www.cnj.jus.br/sistemas/api-cnj-automatizando-o-judiciario/) |
| Dados         | Classes (C), assuntos (A) e movimentos (M), com código e descrição. Sem dado pessoal                                                                                                                                                                              |
| Técnica       | SOAP público (`sgt_ws.php?wsdl`), operação `pesquisarItemPublicoWS(tipoTabela, tipoPesquisa, valorPesquisa)`, resposta em XML. Há servidor de homologação                                                                                                         |
| Atualização   | Versionada pelo CNJ (versões publicadas no SGT); periodicidade **não confirmada**                                                                                                                                                                                 |
| Uso comercial | **Não confirmado** (termos não localizados). Risco baixo: tabela de referência pública                                                                                                                                                                            |
| Status        | `PLANNED`. Importar a tabela em lote **controlado** (versão + data), guardar localmente e usar para padronizar classe, assunto e movimento. Nunca consultar a cada cadastro. Antes: ler os termos no SGT                                                          |

### BrasilAPI

| Campo         | Valor                                                                                                                                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Documentação  | [brasilapi.com.br/docs](https://brasilapi.com.br/docs) (página só em JavaScript, não lida); [repositório](https://github.com/BrasilAPI/BrasilAPI): licença MIT do **código**, "mantido pela comunidade", projeto "sustentável sem financiamento" |
| Dados         | CEP (`/api/cep/v1` ou `v2`) e CNPJ (`/api/cnpj/v1/{cnpj}`). Origem dos dados de CNPJ: Receita Federal, segundo fonte secundária, **não confirmado**. O CNPJ pode trazer o quadro de sócios (dado pessoal)                                        |
| Limites, SLA  | **Sem SLA.** Limites **não confirmados**                                                                                                                                                                                                         |
| Uso comercial | Licença do código não é licença dos dados. **Não confirmado**                                                                                                                                                                                    |
| LGPD          | **CEP:** risco baixo; só o CEP sai. **CNPJ:** sai só o CNPJ, mas a resposta pode ter nomes de sócios. Gravar só o que o usuário aceitar, nunca o QSA inteiro. **CPF nunca é enviado**                                                            |
| Status        | `PLANNED`. **CEP** com consulta pontual, iniciada pelo usuário, com cache e timeout curto. **CNPJ** só depois de confirmar termos e limites, e também pontual. Sem consulta em massa                                                             |

### Fora da matriz (excluídos)

- **Provedores pagos e agregadores comerciais** (Judit, Infosimples, CNPJá pago, Escavador e afins): a regra é "não contratar novos serviços".
- **Raspagem** de portais de tribunais, do CNA/OAB ou de qualquer página com CAPTCHA ou login: proibido pela regra do projeto.
- **Dados abertos da Receita em lote** (base de CNPJ inteira): é carga massiva, e não há necessidade comprovada.

## Próximos passos de validação (humanos)

1. Ler e arquivar, em `private/`:
   - o texto oficial da Portaria 374/2026;
   - os Termos de Uso do DataJud;
   - a Resolução 455/2022;
   - o Swagger do DJEN;
   - os termos do SGT.
2. Decisão jurídica sobre o DJEN em SaaS comercial: termos e limites.
3. Confirmar os limites da BrasilAPI (README e issues) antes de ligar o CNPJ.

## Fontes

- [Portaria 374/2026 (PDF, atos.cnj.jus.br)](https://atos.cnj.jus.br/files/original144713202608196a85c1f168ce3.pdf)
- [Portaria 160/2020 compilada (PDF, atos.cnj.jus.br)](https://atos.cnj.jus.br/files/compilado150115202608196a85c53b90432.pdf)
- [Art. 1 da Portaria 374/26 (JusBrasil)](https://www.jusbrasil.com.br/topicos/955941080/art-1-da-portaria-n-374-de-14-de-agosto-de-2026)
- [DataJud: API Pública (CNJ)](https://www.cnj.jus.br/sistemas/datajud/api-publica/)
- [Tutorial da API Pública DataJud (CNJ)](https://www.cnj.jus.br/wp-content/uploads/2023/05/tutorial-api-publica-datajud-beta.pdf)
- [Termos de uso da API Pública V1.2 (CNJ)](https://formularios.cnj.jus.br/wp-content/uploads/2023/11/Termos-de-uso-api-publica-V1.2.pdf)
- [API Pública DataJud: TJCE](https://www.tjce.jus.br/estatistica/api-publica/)
- [Comunicações Processuais (CNJ)](https://www.cnj.jus.br/programas-e-acoes/processo-judicial-eletronico-pje/comunicacoes-processuais/)
- [Resolução CNJ 455/2022](https://atos.cnj.jus.br/atos/detalhar/4509)
- [SGT: WebService (CNJ)](https://www.cnj.jus.br/sgt/infWebService.php)
- [SGT: manual do WebService (PDF, CNJ)](https://www.cnj.jus.br/wp-content/uploads/2013/09/SGT%20-%20WebService.pdf)
- [Serviços de API do CNJ](https://www.cnj.jus.br/sistemas/api-cnj-automatizando-o-judiciario/)
- [BrasilAPI (GitHub)](https://github.com/BrasilAPI/BrasilAPI)
- [Apify: BrasilAPI CNPJ (padrão de URL, fonte secundária)](https://apify.com/crawlergang/brasil-api-cnpj-scraper)
