# UI UX Pro Max — adoção como dev tool (OSS-UX-01)

> **Classificação: DEV TOOL / DESIGN INTELLIGENCE.** Não é dependência runtime do LegisPro — não entra em `package.json`, não é importado por nenhum código em `src/`, não afeta o bundle do Next.js nem a imagem Docker. É conteúdo consumido só pelo Claude Code enquanto trabalha neste repositório.

## O que é

[`nextlevelbuilder/ui-ux-pro-max-skill`](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) ([uupm.cc](https://www.uupm.cc/)) — um Skill do Claude Code (e de outros assistentes de código) que expõe bases de dados locais pesquisáveis (CSV/JSON) de estilos de UI, paletas por tipo de produto, pares de fontes, diretrizes de UX/acessibilidade, ícones e guias por stack (React/Next.js/Tailwind/shadcn entre outros) — para o assistente consultar ao tomar decisões de design, em vez de "alucinar" convenções.

## Como foi instalado

```bash
npx -y ui-ux-pro-max-cli@2.15.0 init --ai claude
```

Executado na raiz do repositório. O instalador escreveu **só** em `.claude/skills/` (nunca em `src/`, `package.json`, `package-lock.json` ou qualquer caminho de build) — confirmado por `git status` antes e depois da instalação. ~172-173 arquivos, 4,6 MB: `SKILL.md` + `references/*.md` (guias) + `data/*.csv`/`*.json` (bases pesquisáveis) + `scripts/*.py`/`*.cjs` (helpers de geração/validação de tokens, todos scripts locais, nenhum publicado como binário).

> **Atualização CONS-03 (consolidação, 09/09/2026) — `.claude/skills/` deixou de ser versionado.**
> A decisão original desta fase foi commitar `.claude/skills/` no repositório (mesmo raciocínio de versionar `CLAUDE.md`). Revisão de consolidação testou essa premissa em vez de aceitá-la: **dois installs independentes de `npx -y ui-ux-pro-max-cli@2.15.0 init --ai claude`, em diretórios distintos, produziram árvores idênticas byte a byte** (172 arquivos, mesmo SHA-256 em cada um, comparado via `diff -rq` + checksum completo da árvore). Ou seja, a reprodutibilidade que a versão pinada promete é real e comprovada, não assumida — e nesse caso comprovadamente reproduzível, versionar ~88.600 linhas geradas no Git (confirmado via `git diff --shortstat`, 172 arquivos) só custa (tamanho de clone/checkout, ruído de diff a cada upgrade futuro do skill, nada disso nunca lido por humano em review) sem ganhar nada que a versão pinada do `npx` já não garanta sozinha.
>
> **Decisão revisada**: `.claude/skills/` volta a ficar **fora do controle de versão** (`.gitignore`, com o comentário explicando o porquê e o comando exato de reprodução). Qualquer sessão do Claude Code que precise do skill roda:
>
> ```bash
> npx -y ui-ux-pro-max-cli@2.15.0 init --ai claude
> ```
>
> — sempre a mesma versão pinada nesta linha (não `latest`), reproduz a árvore idêntica sempre que rodado. Nada nesta mudança altera a classificação (`Dev Tool`, nunca runtime) nem a licença (abaixo) — só onde o artefato vive.

## Versão / revisão

| Item                            | Valor                                  |
| ------------------------------- | -------------------------------------- |
| Pacote instalador (npm)         | `ui-ux-pro-max-cli@2.15.0`             |
| Repositório de origem dos dados | `nextlevelbuilder/ui-ux-pro-max-skill` |
| Tag correspondente              | `v2.15.0` (2026-08-13)                 |
| Data da instalação nesta fase   | 2026-09-09                             |

## Licença

**MIT** — confirmada em duas fontes independentes:

- `gh api repos/nextlevelbuilder/ui-ux-pro-max-skill` → `license.spdx_id = "MIT"`.
- `LICENSE` do repositório: `MIT License, Copyright (c) 2024 Next Level Builder`.
- `ui-ux-pro-max-cli@2.15.0` no registro npm: `license: MIT`.

**Nota — um arquivo isolado não é MIT**: `.claude/skills/ui-styling/LICENSE.txt` (instalado neste commit) contém o texto integral da **Apache License 2.0**, não MIT. Investigado até a origem: no repositório upstream, esse mesmo `LICENSE.txt` foi adicionado num commit (`1c2cb32e`, 2026-03-10, "feat(skills): add `ui-styling` skill") que também trazia um diretório `canvas-fonts/` com `.ttf` reais — cada fonte com seu **próprio** `-OFL.txt` (SIL Open Font License), a licença de fato aplicável a cada fonte individual do Google Fonts. Ou seja: nem no repositório upstream o `LICENSE.txt` (Apache-2.0) corresponde às fontes que o acompanhavam (essas são OFL, não Apache) — parece um arquivo de empacotamento deixado para trás, não uma licença que descreve algo específico ali dentro. **E**, mais relevante para nós: o `canvas-fonts/` nem chega a ser instalado pelo `ui-ux-pro-max-cli` (nem no pacote npm, nem no que foi escrito neste repositório) — confirmado inspecionando o tarball do npm e o `git status` pós-instalação. Resultado prático: temos um `LICENSE.txt` (Apache-2.0) órfão, sem nenhum conteúdo Apache-2.0 real por perto. Sem risco (nada aqui é redistribuído pelo LegisPro — é instrução para o Claude Code, nunca embarcado no produto), mas registrado aqui pela mesma régua de rigor já aplicada a achados semelhantes em `docs/legispro/THIRD_PARTY_LICENSES.md` (caso `buffers@0.1.1`).

**Nenhuma licença encontrada é incompatível com uso comercial fechado** — mesmo a Apache-2.0 órfã acima seria permissiva mesmo que se aplicasse a algo.

## Escopo — por que não é dependência runtime

- Nada em `.claude/skills/` é importado por código TypeScript/JavaScript da aplicação — os arquivos `.py`/`.cjs` são utilitários que só rodam quando o próprio Claude Code os invoca deliberadamente (ex.: gerar um arquivo de design tokens a partir dos dados), nunca como parte de `npm run build`/`npm start`/`next build`.
- `ui-ux-pro-max-cli` não foi adicionado a `package.json` — foi executado uma vez via `npx -y ... @2.15.0` (versão pinada explicitamente, não `latest`) e não deixa nenhum rastro em `node_modules`.
- Confirmado: `npx tsc --noEmit`, `npm run build` e a suíte de testes desta fase não tocam em nada dentro de `.claude/` (fora do escopo de compilação do TypeScript/Next.js).

## Comportamento de rede

Inspecionado o `dist/index.js` do `ui-ux-pro-max-cli@2.15.0` (baixado via `npm pack`, lido antes de executar) antes de rodar o instalador: a única chamada de rede (`fetch`) é contra `api.github.com/repos/nextlevelbuilder/ui-ux-pro-max-skill/releases` — usada para checar/baixar a versão mais recente do próprio skill (equivalente a qualquer CLI que verifica sua própria atualização, ex.: `npm outdated`). Nenhuma telemetria, nenhum analytics, nenhum endpoint de terceiro além do próprio repositório GitHub do projeto.

## Sinais de manutenção/confiabilidade

| Sinal                                                | Valor                                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Último push ao repositório                           | 2026-09-06 (3 dias antes desta instalação)                                            |
| Contribuidores                                       | 30                                                                                    |
| Issues abertas                                       | 84                                                                                    |
| Downloads npm (`ui-ux-pro-max-cli`), últimos 30 dias | ~79.300                                                                               |
| Downloads npm, últimos 7 dias                        | ~12.800                                                                               |
| Dependências diretas do CLI                          | `chalk`, `commander`, `ora`, `prompts` — 4 pacotes bem conhecidos, sem binário nativo |

Volume de download orgânico consistente (não é só contagem de estrelas do GitHub, que pode ser inflada) — tratado como sinal suficiente de adoção real para uma dependência **dev-only**, sem gate de segurança adicional além da leitura do código feita acima.

## Decisão

**ADOTAR — uso exclusivo de dev tooling, instalação reproduzível (não vendorizada).** Documentado aqui, versão pinada (`ui-ux-pro-max-cli@2.15.0`) fixada neste documento e em `.gitignore`. Nenhuma ativação automática de nada em produção decorre desta instalação — o skill só influencia como o Claude Code (eu) trabalha neste repositório, e só nas sessões onde alguém rodou o comando de instalação localmente.

Ver `docs/legispro/adr/ADR-0001-ui-ux-pro-max-devtool-strategy.md` para a decisão completa (opções consideradas, critérios, consequências).

## Como foi usado nesta fase

Consultado `data/products.csv` (perfil de raciocínio "SaaS"/B2B), `data/ux-guidelines.csv` (as 119 diretrizes, priorizadas conforme a tabela em `.claude/skills/ui-ux-pro-max/SKILL.md`), `data/styles.csv` (candidatos a estilo visual compatíveis com "profissional/sóbrio/premium sem luxo/tecnológico sem parecer dev tool") e as referências de stack (`data/stacks/nextjs.csv`, `.claude/skills/ui-styling/references/tailwind-*.md`, `shadcn-*.md`) para embasar `docs/legispro/design/LEGISPRO_DESIGN_SYSTEM.md`, `UX_AUDIT.md` e `UX_MIGRATION_PLAN.md` — decisões de arquitetura de componentes e UX permaneceram sob análise direta (não geradas cegamente a partir do dado). Esses caminhos (`.claude/skills/...`) existiam localmente no momento da consulta (instalação reproduzida ad-hoc, ver nota acima) — não pressupõem que o diretório esteja commitado para quem ler este documento depois.
