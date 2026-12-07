# Gerador de documentos

Gera contratos, procurações e declarações a partir dos modelos do escritório,
com os dados já cadastrados e a identidade visual do próprio escritório. A
prévia na tela e o PDF saem do **mesmo** motor de layout.

Exemplos deste documento são fictícios.

## Fluxo

1. A pessoa escolhe modelo, cliente, processo (opcional) e advogado(a) que
   assina (opcional).
2. `GET /api/painel/documentos/variaveis` devolve os valores já cadastrados
   e autorizados, com a origem de cada um.
3. No navegador, `resolveDocumentVariables` cruza o modelo, os valores
   automáticos e o que a pessoa completou. A tela mostra o que falta
   (`DocumentValidationSummary`) e a prévia (`DocumentPreview`).
4. Enquanto faltar campo **obrigatório**, só dá para baixar uma **minuta**
   (PDF marcado "MINUTA" em todas as páginas, que não é gravado).
5. "Emitir" chama `POST /api/painel/documentos`. O servidor recalcula tudo
   com o mesmo resolvedor, recusa com **422** `{ missingRequired }` se faltar
   obrigatório e grava o texto final, os valores e um snapshot do layout.
6. O PDF é montado no navegador (jsPDF) a partir do texto gravado e do
   snapshot.

## Módulos (`src/lib/documentos/`)

| Módulo                          | Papel                                                                                                                                                                         |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layout.ts`                     | Motor de layout puro: A4, margens, cabeçalho, rodapé, quebra de página, justificação, marca-d'água. Devolve elementos posicionados em pt.                                     |
| `pdf.ts`                        | Desenha o layout com jsPDF (`buildDocumentPdf`, `downloadDocumentPdf`). Mede o texto como o jsPDF desenha (sem kerning).                                                      |
| `pdf-text.ts`                   | `toPdfSafeText`: deixa o texto dentro do WinAnsi das fontes padrão (≤ vira <=, → vira ->, ideograma vira ?). Sem isso o jsPDF recodifica a linha inteira e embaralha o texto. |
| `branding.ts`                   | Tipo, padrão, faixas e normalização da identidade visual.                                                                                                                     |
| `identidade.ts`                 | Dados de texto do escritório (nome, advogado(a), OAB, CNPJ, endereço, contato) e de onde cada um veio.                                                                        |
| `logo-image.ts`                 | Regras do logotipo (PNG/JPEG, 1 MB, dimensões), leitura do tamanho, encaixe proporcional.                                                                                     |
| `branding-repository.ts`        | Servidor: lê e grava identidade, identidade visual e logotipo (cota + auditoria).                                                                                             |
| `document-variable-resolver.ts` | Resolvedor central: valores automáticos, obrigatórios × opcionais, texto final. Usado pelo navegador e pelo servidor.                                                         |
| `variable-sources.ts`           | Servidor: carrega cliente, processo, honorários e advogado(a), respeitando tenant e escopo.                                                                                   |
| `scope-grants.ts`               | Permissões `clients:VIEW` / `processes:VIEW` que liberam essas fontes.                                                                                                        |
| `snapshot.ts`                   | Snapshot do layout gravado em `GeneratedDocument.data.$layout`.                                                                                                               |

## Componentes (`src/components/painel/documentos/`)

| Componente                          | Papel                                                                                                 |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `DocumentPreview`                   | Páginas A4 em SVG a partir do mesmo `layoutDocument` do PDF. Campos pendentes aparecem destacados.    |
| `DocumentHeader` / `DocumentFooter` | Regiões de cabeçalho (logo + timbrado) e rodapé (contato + "Página n de N").                          |
| `LayoutElementSvg`                  | Um elemento do layout em SVG (texto com a largura medida, imagem, linha).                             |
| `DocumentValidationSummary`         | Obrigatórios faltando (com link para o campo) e opcionais vazios.                                     |
| `DocumentBrandingSettings`          | Controles da identidade visual (alinhamento, tamanho, cabeçalho, rodapé, marca-d'água, margens).      |
| `DocumentosIdentidadePagina`        | Configurações → Documentos e identidade visual: logotipo, dados do escritório, padrão visual, prévia. |
| `document-identity-client.ts`       | Busca e cache da identidade; `downloadGeneratedDocument` baixa um documento emitido.                  |

## Identidade visual

- **Por escritório**, em `Setting`:
  - `documentos.identidade-visual` guarda o JSON da identidade visual;
  - `documentos.logo` guarda o logotipo em base64, com o tipo e as dimensões.
- Os dados de texto do escritório ficam em `Tenant.contact`.
- O logotipo fica no banco, não em `public/`: arquivo gravado depois do build
  não é servido pelo `next start`.
- **Padrão sem logotipo:** documento limpo, só com o timbrado de texto (se
  houver dados do escritório). O logotipo do LegisPro nunca é usado.
- **Marca-d'água:** desligada por padrão. Só aparece com logotipo enviado e
  opção ligada, com opacidade entre 3% e 15%, atrás do texto.
- **Por documento:** o gerador parte do padrão do escritório e permite
  mudar só aquele documento. O padrão não muda.
- **Margens** de 10 a 45 mm (padrão 20/18/25/20: superior/inferior/esquerda/direita).
- **Logotipo** em três tamanhos de altura máxima (32/46/64 pt) e no máximo
  42% da largura útil, sempre proporcional. Pode ficar à esquerda, no centro
  ou à direita.

### Upload do logotipo

`POST /api/painel/documentos/identidade/logo` (multipart, campo `file`):

- só arquivo, nunca URL;
- tipo real pelos bytes (`file-type`): PNG ou JPEG. SVG, HTML, PDF e
  executáveis são recusados com 415;
- até 1 MB (413), de 32 a 4000 px por lado, até 12 MP, proporção até 8:1;
- PNG precisa decodificar no jsPDF; JPEG precisa ter os marcadores SOS e EOI;
- o espaço é reservado na cota `storageGb` dentro da mesma transação
  (`withStorageReservation`). `usedStorageBytes` conta as duas chaves de
  `Setting`;
- a auditoria registra `OFFICE_LOGO_UPDATE` / `OFFICE_LOGO_REMOVE` com tipo,
  bytes e dimensões, nunca a imagem.

## Layout e paginação

- A4 (595,28 × 841,89 pt). Margens vêm da identidade visual.
- A primeira linha em maiúsculas vira o título (centralizado). As linhas em
  maiúsculas sem ponto final e sem variável viram títulos de cláusula (negrito).
- O título e os títulos de cláusula levam junto ao menos 2 linhas do texto
  seguinte; não ficam sozinhos no pé da página.
- O parágrafo não deixa órfã nem viúva.
- O bloco de assinatura (linha `____` + até 4 linhas) nunca é dividido.
- O **fecho** (até 2 parágrafos antes das assinaturas, como a fórmula final e
  "local, data", e todas as assinaturas finais) fica na mesma página, se
  couber em 60% de uma página. Assim nenhuma página tem só assinatura.
- O texto justificado volta a alinhar à esquerda quando o espaço entre
  palavras passaria de 4 espaços.
- "Página n de N" só aparece quando há mais de uma página.

## Variáveis

Obrigatoriedade:

- `required` → obrigatório;
- `required_pf` / `required_pj` → obrigatório conforme o tipo de cliente;
- `optional` → se ficar vazio, vira uma linha em branco
  (`____________________`) no documento final.

Variável fora do catálogo (modelo personalizado) é obrigatória e de
preenchimento manual. Nada é inventado: campo vazio no cadastro fica vazio.

| Variável                                                         | Obrig. | Origem automática                                                                                              |
| ---------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------- |
| `nome_cliente`                                                   | sim    | cliente                                                                                                        |
| `cpf`                                                            | PF     | cliente                                                                                                        |
| `cnpj`                                                           | PJ     | cliente                                                                                                        |
| `documento_cliente`                                              | sim    | CPF (PF) ou CNPJ (PJ) do cliente                                                                               |
| `rg`, `nacionalidade`, `estado_civil`, `profissao`               | não    | cliente                                                                                                        |
| `endereco_cliente`                                               | sim    | cliente (só com a rua preenchida)                                                                              |
| `telefone_cliente`, `email_cliente`, `renda_mensal`              | não    | cliente                                                                                                        |
| `numero_processo`                                                | sim    | processo (formato CNJ)                                                                                         |
| `tipo_acao`, `vara`, `comarca`, `valor_causa`, `parte_contraria` | sim    | processo                                                                                                       |
| `objeto_servico`                                                 | sim    | manual                                                                                                         |
| `valor_honorarios`                                               | sim    | honorário do processo, só se houver **um** ativo (fixo em R$ ou "N% sobre o valor da causa")                   |
| `forma_pagamento`                                                | sim    | honorário fixo à vista ("à vista"); outros casos, manual                                                       |
| `nome_advogado`, `oab`                                           | sim    | sempre o mesmo par: escolhido(a) → responsável pelo processo → responsável pelo cliente → padrão do escritório |
| `nome_escritorio`, `endereco_escritorio`                         | sim    | escritório                                                                                                     |
| `cnpj_escritorio`, `telefone_escritorio`, `email_escritorio`     | não    | escritório                                                                                                     |
| `cidade_foro`                                                    | sim    | cidade/UF do escritório                                                                                        |
| `data_atual`, `data_extenso`                                     | sim    | data de hoje (fuso America/Sao_Paulo)                                                                          |
| `local_data`                                                     | sim    | "Cidade, 7 de dezembro de 2026" (só com cidade do escritório)                                                  |

Honorários só são lidos com `processes:VIEW`. Sem permissão, a pessoa
completa os campos à mão.

O valor revisado no gerador vale **só para aquele documento**: o cadastro
não muda.

### Quem pode assinar

O campo "Advogado(a) que assina" lista (`listLawyerOptions`):

- as OABs cadastradas em **Configurações → OABs e publicações**, com o nome
  do membro vinculado ou, sem vínculo, com o nome informado no cadastro;
- os membros ativos com OAB no próprio perfil, se essa OAB ainda não
  apareceu.

Ficam de fora: OAB sem nome, OAB vinculada a quem não é mais membro ativo e
qualquer cadastro de outro escritório. A escolha vai para a API como chave
(`usuario:<id>` ou `oab:<id>`) e é conferida de novo no servidor. Chave fora
da lista dá **400** e nada é gravado. Nome e OAB saem sempre do mesmo
cadastro, no texto e no timbrado.

Num escritório com vários profissionais, cadastre a OAB de cada um com o
nome. Sem escolha no gerador, vale a ordem da tabela acima.

## Permissões e isolamento

| Rota                                                 | Permissão                                            | Observação                                                                  |
| ---------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------- |
| `GET /api/painel/documentos/identidade`              | `documents:VIEW`                                     | sempre o tenant da sessão                                                   |
| `PUT /api/painel/documentos/identidade`              | `settings:EDIT`                                      | `{ identity?, branding? }`; `tenantId` do corpo é ignorado                  |
| `POST/DELETE /api/painel/documentos/identidade/logo` | `settings:EDIT`                                      | ver "Upload do logotipo"                                                    |
| `GET /api/painel/documentos/variaveis`               | `documents:VIEW` + `clients:VIEW` / `processes:VIEW` | só ids na URL; cliente/processo de outro tenant → 404; fora do escopo → 403 |
| `POST /api/painel/documentos`                        | `documents:CREATE` + as mesmas                       | 422 com `missingRequired`                                                   |

Em modo somente leitura, as gravações (`EDIT`/`CREATE`) são recusadas por
`requireTenantPermission`. A leitura continua.

## Documentos já emitidos

- O texto gravado não muda.
- Documentos novos guardam em `data.$layout` a identidade visual, a
  formatação e o timbrado (nome, OAB, contato) do momento da emissão.
- Documentos antigos (sem snapshot) são baixados com o padrão atual do
  escritório.
- O **logotipo não é copiado** para cada documento, para não multiplicar o
  uso da cota. Um documento antigo baixado depois da troca do logotipo sai
  com o logotipo novo.

## Escritórios que usavam `OFFICE_*`

Antes deste gerador, nome, advogado(a), OAB, CNPJ, endereço e contato do
timbrado vinham de variáveis de ambiente do servidor (`OFFICE_NAME`,
`OFFICE_OAB` etc., lidas por `src/lib/documentos/office.ts`). Era um único
conjunto por instalação. Agora cada escritório tem o seu cadastro, e essas
variáveis **não são mais lidas**.

Os valores não são copiados automaticamente: copiar um dado global para um
escritório poderia pôr os dados de um escritório nos documentos de outro.
Quem usava `OFFICE_*` refaz o cadastro uma vez, pela tela.

### Passo a passo

1. **Antes de publicar a versão**, o operador anota os valores atuais de
   `OFFICE_*` do servidor. Guarde em local privado, nunca em issue, PR ou
   chat público.
2. Depois de publicar, alguém com permissão `settings:EDIT` no escritório
   abre **Configurações → Documentos e identidade visual**
   (`/painel/configuracoes/identidade-documentos`) e preenche os campos:

   | Variável antiga                 | Campo novo                                         |
   | ------------------------------- | -------------------------------------------------- |
   | `OFFICE_NAME`                   | Nome do escritório                                 |
   | `OFFICE_LAWYER_NAME`            | Advogado(a) padrão (preencha junto com a OAB)      |
   | `OFFICE_OAB`                    | OAB, no formato `OAB/SP 123.456`                   |
   | `OFFICE_CNPJ`                   | CNPJ                                               |
   | `OFFICE_ADDRESS`                | Endereço (sem cidade/UF)                           |
   | `OFFICE_CITY` / `OFFICE_STATE`  | Cidade / UF                                        |
   | `OFFICE_CITY_STATE`             | não existe mais: o texto é montado com Cidade + UF |
   | `OFFICE_PHONE` / `OFFICE_EMAIL` | Telefone / E-mail                                  |

3. Se o escritório tem **mais de um profissional**, cadastre a OAB de cada um,
   com o nome, em **Configurações → OABs e publicações**. Assim cada um aparece
   no gerador (ver "Quem pode assinar").
4. Se quiser o logotipo no timbrado, envie-o na mesma tela (PNG ou JPG, até
   1 MB). Sem logotipo, o documento sai limpo, sem imagem.
5. Gere a **prévia** de um modelo com um cliente de teste e confira o
   timbrado, o rodapé e as assinaturas antes de emitir.
6. Com o cadastro conferido, o operador **remove** as `OFFICE_*` do ambiente.
   Elas já não são lidas; tirá-las evita confusão.

### Se nada for feito

- O timbrado usa o que dá para deduzir do próprio escritório: o nome do
  escritório, a primeira OAB cadastrada (com o nome dela) e o CNPJ da
  unidade principal. A tela mostra a origem de cada valor.
- O que não tiver origem fica vazio. Se um modelo exigir o dado (por exemplo
  `{{oab}}`), a emissão fica bloqueada até alguém escolher ou completar o
  valor. Nada é inventado.
- Os documentos já emitidos não mudam (ver "Documentos já emitidos").

### Não confundir

- A constante `OFFICE_EMAIL` de `src/lib/email/mailer.ts` lê
  `BOOKING_NOTIFY_EMAIL`, que é o destinatário das notificações de
  agendamento. Ela não tem relação com documentos e continua valendo.
- A OAB das publicações (DJEN) já vem de **Configurações → OABs e
  publicações**, não de `OFFICE_OAB`.

## Defeito corrigido: logotipo gigante

Antes, `pdf.ts` tratava `public/brand/logo.png` (o logotipo do LegisPro,
640×480) como papel timbrado A4. Desenhava a imagem com
`addImage(…, 0, 0, larguraDaPágina, alturaDaPágina)` em toda página:

- a imagem 4:3 era esticada até ocupar a página inteira e ficava distorcida;
- ficava atrás do texto;
- era igual para todo escritório.

Os dados do escritório vinham fixos de `office.ts`. Agora:

- o logotipo é o do escritório, encaixado numa caixa proporcional no cabeçalho;
- os dados vêm do cadastro do tenant;
- `office.ts` foi removido.

## Limitações conhecidas

- O PDF usa as fontes padrão do PDF (Helvetica, Times, Courier), que cobrem
  português; símbolos fora do WinAnsi são trocados (veja `pdf-text.ts`).
- O nome do documento não é impresso. O título do PDF é o primeiro título
  do modelo.
- O estado civil sai com inicial maiúscula ("Casado(a)"), como no cadastro.

## Testes

- Unidade:
  - `layout.test.ts`, `pdf.test.ts` (PDF real em Node), `pdf-text.test.ts`;
  - `branding.test.ts`, `logo-image.test.ts`;
  - `branding-repository.test.ts` (arquivos maliciosos);
  - `document-variable-resolver.test.ts`.
- Rotas: `src/app/api/painel/documentos/identidade/route.test.ts`.
- Integração com o banco de teste:
  - arquivo `document-generator.integration.test.ts`;
  - cobre isolamento entre escritórios, cota com o logotipo, 422, snapshot,
    escopo, escolha entre vários profissionais (e recusa de quem não pode
    assinar) e documento histórico intacto.
- A conferência visual (PDFs renderizados em PNG) usa dados sintéticos e
  fica fora do repositório.
