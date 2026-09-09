# ADR-0001 — UI UX Pro Max: estratégia de dev tool (reprodutível, não vendorizado)

**Status:** Aceito (09/09/2026, CONS-03)

## Contexto

`nextlevelbuilder/ui-ux-pro-max-skill@2.15.0` (MIT) foi adotado como skill de dev tool do Claude Code — nunca dependência runtime do LegisPro (não entra em `package.json`, não é importado por `src/`). A instalação (`npx ui-ux-pro-max-cli init --ai claude`) escreve ~172 arquivos/4,6 MB em `.claude/skills/`.

A decisão original (fase OSS-UX-01) foi versionar essa árvore no Git — mesmo raciocínio de versionar `CLAUDE.md`: fixar a versão evita que sessões futuras peguem dados diferentes silenciosamente. Na prática, isso adicionou **88.597 linhas em 172 arquivos** ao repositório (confirmado via `git diff --shortstat`) contra só 611 linhas de documentação de design de fato produzida a partir desse conteúdo — uma razão de ~145:1.

## Opções consideradas

- **A — Vendorizar toda a skill no repositório.** Decisão original. Garante que o conteúdo está sempre presente, mas custa tamanho de repo/clone, ruído de diff a cada upgrade futuro do skill, e nada em `src/`/CI jamais lê esse conteúdo.
- **B — Não versionar; instalação reproduzível por versão fixa.** Reprodutibilidade depende de a versão pinada do instalador produzir sempre o mesmo resultado — precisa ser **provada**, não assumida.
- **C — Versionar só os arquivos mínimos necessários** (ex.: só o `SKILL.md` principal). Reduz volume, mas fragmenta o skill (referências internas entre `SKILL.md`/`data/`/`scripts/` deixam de funcionar) e ainda exige decidir "o que é mínimo" sem garantia de não quebrar uma referência cruzada.

## Decisão

**Opção B.** Testado antes de decidir (não assumido): dois installs independentes de `npx -y ui-ux-pro-max-cli@2.15.0 init --ai claude`, em diretórios distintos, produziram **172 arquivos com SHA-256 idêntico em cada um** (`diff -rq` + checksum completo da árvore, zero diferença). A versão pinada garante reprodutibilidade byte a byte sozinha — vendorizar não acrescenta nenhuma garantia que o pin já não desse.

`.claude/skills/` foi removido do controle de versão (`git rm -r --cached`, mantido em disco) e adicionado ao `.gitignore` com o comando exato de reprodução documentado inline. `docs/legispro/oss/UI_UX_PRO_MAX_ADOPTION.md` atualizado para refletir a nova estratégia — licença (MIT núcleo + a anomalia Apache-2.0 órfã já documentada) permanece inalterada, só o local do artefato mudou.

## Consequências

- **Ganho**: repositório ~88,6 mil linhas mais enxuto; nenhum diff futuro de upgrade do skill polui o histórico do produto; clone/checkout mais rápido.
- **Custo**: qualquer sessão do Claude Code que precise do skill precisa rodar o comando de instalação uma vez (não é automático) — documentado em `UI_UX_PRO_MAX_ADOPTION.md` e neste ADR.
- **Risco residual, mitigado**: se o pacote npm `ui-ux-pro-max-cli@2.15.0` algum dia for removido/alterado no registro (improvável — versões publicadas no npm são imutáveis por política da plataforma), a reprodução pararia de funcionar. Aceito como risco baixo, consistente com como o projeto já trata qualquer outra dependência de versão pinada (`package-lock.json`).
