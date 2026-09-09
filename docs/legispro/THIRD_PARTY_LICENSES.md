# THIRD PARTY LICENSES — auditoria de licenças open source

> Fase 1.2R. O código próprio do LegisPro é proprietário (ver `LICENSE`). Este documento audita as licenças das **dependências de terceiros** (`node_modules`, via `package.json`/`package-lock.json`) para confirmar que nenhuma é incompatível com um produto SaaS comercial fechado.

## Como foi gerado

```bash
npx license-checker --summary          # contagem por licença
npx license-checker --json             # detalhe por pacote (nome, versão, licença, repo)
```

Reexecutar após qualquer mudança relevante em `package-lock.json` — este documento é um snapshot, não é mantido automaticamente.

**Total**: 915 pacotes únicos (produção + desenvolvimento, `npm ci` em 2026-09-08).

## Resumo por licença

| Licença                                        | Pacotes | Classificação                                                                                  |
| ---------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------- |
| MIT                                            | 704     | ✅ Aprovado                                                                                    |
| Apache-2.0                                     | 118     | ✅ Aprovado                                                                                    |
| ISC                                            | 48      | ✅ Aprovado                                                                                    |
| BSD-3-Clause                                   | 9       | ✅ Aprovado                                                                                    |
| BSD-2-Clause                                   | 9       | ✅ Aprovado                                                                                    |
| MPL-2.0                                        | 5       | ✅ Aprovado (weak copyleft — arquivo-a-arquivo, não afeta código próprio que só consome a lib) |
| MIT\*                                          | 3       | ✅ Aprovado (licença MIT com nota do mantenedor, sem restrição adicional)                      |
| BlueOak-1.0.0                                  | 3       | ✅ Aprovado (permissiva, equivalente a MIT/BSD)                                                |
| (MIT AND Zlib)                                 | 2       | ✅ Aprovado                                                                                    |
| Apache-2.0 AND LGPL-3.0-or-later (+ variantes) | 2       | ✅ Aprovado com nota — ver seção "Revisados"                                                   |
| Python-2.0                                     | 1       | ✅ Aprovado — ver seção "Revisados"                                                            |
| Unlicense                                      | 1       | ✅ Aprovado (domínio público)                                                                  |
| Custom (URL do repositório)                    | 1       | ⚠️ Revisão necessária — ver seção "Revisados"                                                  |
| CC-BY-4.0                                      | 1       | ✅ Aprovado — dado (caniuse-lite), não código; exige atribuição                                |
| (MPL-2.0 OR Apache-2.0)                        | 1       | ✅ Aprovado (dual license, usamos Apache-2.0)                                                  |
| (MIT OR GPL-3.0-or-later)                      | 1       | ✅ Aprovado — ver seção "Revisados"                                                            |
| CC0-1.0                                        | 1       | ✅ Aprovado (domínio público)                                                                  |
| MIT-0                                          | 1       | ✅ Aprovado                                                                                    |
| 0BSD                                           | 1       | ✅ Aprovado                                                                                    |
| (MIT OR CC0-1.0)                               | 1       | ✅ Aprovado                                                                                    |
| MIT AND ISC                                    | 1       | ✅ Aprovado                                                                                    |
| UNLICENSED                                     | 1       | N/A — é o próprio pacote `legispro`, não uma dependência de terceiros                          |

**Nenhuma dependência com GPL-only, AGPL, SSPL ou BSL foi encontrada.** Nenhuma incompatível com uso comercial fechado.

## Revisados individualmente

| Pacote                                                                                             | Licença                                              | Análise                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@img/sharp-wasm32`, `@img/sharp-win32-x64` (bindings nativos do `sharp`, processamento de imagem) | Apache-2.0 AND LGPL-3.0-or-later                     | LGPL é copyleft fraco: só exige compartilhar modificações NA PRÓPRIA biblioteca LGPL, não afeta o código que apenas a consome (nosso caso — usamos `sharp` via API pública, sem modificar seu código-fonte). Uso comercial fechado é seguro.                                                                                                                                                                                              |
| `argparse@2.0.1`                                                                                   | Python-2.0                                           | Apesar do nome, é a licença permissiva da Python Software Foundation (não relacionada ao interpretador Python) — equivalente em permissividade a BSD/MIT. Uso comercial livre.                                                                                                                                                                                                                                                            |
| `buffers@0.1.1`                                                                                    | Custom: `http://github.com/substack/node-bufferlist` | Pacote antigo e pequeno (dependência transitiva profunda), sem tag SPDX reconhecida — o `license-checker` não consegue confirmar os termos automaticamente. **Risco prático baixo** (pacote utilitário sem uso direto no código do produto), mas fica registrado como pendente de confirmação manual antes de qualquer redistribuição do código-fonte a terceiros (não se aplica hoje — LegisPro roda como serviço, não é redistribuído). |
| `jszip@3.10.1`                                                                                     | (MIT OR GPL-3.0-or-later)                            | Dual-licenciado — o consumidor escolhe sob qual licença usar. LegisPro usa sob **MIT**. Aprovado.                                                                                                                                                                                                                                                                                                                                         |
| `caniuse-lite`                                                                                     | CC-BY-4.0                                            | É DADO (tabela de compatibilidade de browsers para o Autoprefixer/Browserslist), não código executável do produto. CC-BY exige apenas atribuição, sem restrição de uso comercial — já satisfeita por este documento.                                                                                                                                                                                                                      |

## Regra de incorporação

Nenhuma dependência nova deve ser adicionada com licença GPL-only, AGPL, SSPL, BSL ou "source-available" restritiva sem revisão explícita antes do merge — consistente com `docs/legispro/OPEN_SOURCE_CATALOG.md`, que já aplica esse filtro na escolha de bibliotecas para acelerar features do LegisPro.

## Avisos de copyright de terceiros

Os avisos de copyright/licença de cada pacote open source permanecem nos respectivos diretórios em `node_modules/<pacote>/LICENSE` (não versionado no Git, reconstruído via `npm ci`) — nenhum aviso de terceiros foi removido ou alterado. Este documento é um índice/auditoria, não substitui os arquivos de licença originais de cada dependência.
