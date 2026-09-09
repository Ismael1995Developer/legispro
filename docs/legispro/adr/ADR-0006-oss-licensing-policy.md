# ADR-0006 — Política de licenciamento OSS do LegisPro

**Status:** Aceito (09/09/2026, CONS-14, formalizando prática já seguida desde a Fase 1.2R)

## Contexto

O LegisPro adotou, ao longo de várias fases (Fase 1.2R, OSS Group A, OSS-UX-01, OSS-PROD-01), uma disciplina consistente de auditoria de licença antes de qualquer dependência — mas essa disciplina nunca foi registrada como política formal, só praticada repetidamente. Esta fase de consolidação tornou essa prática explícita como ADR, para deixar de depender de cada fase individual "lembrar" de repeti-la.

## Decisão

1. **Licenças aceitas sem revisão adicional**: MIT, Apache-2.0, BSD (2/3-clause), ISC — permissivas, compatíveis com SaaS comercial fechado.
2. **Qualquer outra licença** (GPL, AGPL, SSPL, Commons Clause, BSL, source-available, custom) — nunca incorporada automaticamente. Marcada `REVIEW_REQUIRED` na shortlist (`docs/legispro/OPEN_SOURCE_SHORTLIST.md`) até decisão humana explícita.
3. **Licença verificada na fonte real**, não assumida do README/badge: `gh api repos/<owner>/<repo>` (`license.spdx_id`), o arquivo `LICENSE` da tag/versão exata, e o campo `license` do `package.json` publicado no registro npm — as três fontes devem concordar; uma divergência (como o caso `.claude/skills/ui-styling/LICENSE.txt`, Apache-2.0 órfão dentro de um pacote MIT, `docs/legispro/oss/UI_UX_PRO_MAX_ADOPTION.md`) é documentada, não ignorada nem escondida.
4. **Núcleo aberto separado de camada comercial**: quando um projeto MIT/Apache-2.0 tem uma oferta comercial paga (Tiptap Pro/Collaboration/Cloud/Content AI, Schedule-X Premium — ambos confirmados diretamente na documentação/site do próprio projeto, não assumidos), o núcleo gratuito e a camada paga são **linhas separadas** na shortlist, nunca uma única entrada que poderia ser confundida como "tudo incluído". Recurso comercial nunca entra na arquitetura como se fosse OSS.
5. **Vulnerabilidades verificadas via OSV.dev** (`api.osv.dev/v1/query`) na versão exata candidata — não a versão mais recente por padrão, a versão que de fato seria instalada.
6. **Dev tools (nunca runtime) seguem a mesma régua de licença**, mesmo não indo para `package.json`/bundle — ver ADR-0001. Classificação `Dev Tool` não isenta da auditoria, só muda onde/como o artefato é entregue.
7. **`docs/legispro/THIRD_PARTY_LICENSES.md` é o snapshot agregado** (via `license-checker`) de todas as dependências instaladas — regenerado após qualquer mudança relevante em `package-lock.json`, não mantido manualmente linha a linha.

## Consequências

- Toda fase de auditoria futura (adoção de nova lib, upgrade de major) segue este checklist sem precisar redescobri-lo.
- `docs/legispro/OPEN_SOURCE_SHORTLIST.md` é o catálogo operacional (o que, quando, como); este ADR é a régua que qualquer entrada daquele catálogo precisa ter passado antes de chegar a `APPROVED`/`ADOPTED`.
