# AGENTS.md

As regras permanentes de engenharia e de repositório público estão em `CLAUDE.md`.
Leia esse arquivo antes de alterar código, documentação ou Git.

Para telas e componentes, vale também a seção "Telas, componentes, acessibilidade e segurança" do `CLAUDE.md`: reutilize `ProcessIdentity` e `ProcessNumberCopy`, respeite o RBAC no servidor, mantenha teclado e área de toque de 44 px e não crie registro a partir de texto sem confirmação humana.

## Repositório público

O GitHub deste projeto é público. Antes de qualquer commit ou push:

- Revise `git diff` e os arquivos novos. Não use `git add .` nem `git add -A`.
- Com as mudanças já no stage, rode `powershell -File scripts/verificar-segredos.ps1`. A saída não mostra o valor de segredo.
- O push só sai depois da mesma checagem nos commits novos, pelo hook `.githooks/pre-push`. Ative uma vez por clone: `git config core.hooksPath .githooks`. Sem gitleaks no PATH (ou em `GITLEAKS_PATH`), o push é bloqueado. Não use `--no-verify`.
- Não versione `.env` real, token, chave privada, certificado, dump, backup, dado de cliente, peça jurídica, preço, margem, roadmap interno ou relatório da FORGE.
- Documentação necessária ao desenvolvimento usa exemplo fictício. O original sensível fica fora do Git, em disco privado.
- Não publique relatório de auditoria de segurança.
- Não reescreva histórico e não faça force push. Não rotacione credencial de produção sem a FORGE.
- A `main` exige pull request e o check `ci`. Publicar imagem é manual (`workflow_dispatch`) e não troca o container em produção.
