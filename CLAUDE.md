# CLAUDE.md

## Delegação ao modelo local (economia de tokens)

Servidor MCP `local-agent` (em `~/.claude/local-agent/`) rodando via Ollama nesta
máquina. As ferramentas leem os arquivos localmente e devolvem só a resposta — o
conteúdo bruto **não entra no contexto**. É daí que vem a economia.

Hardware: Ryzen 5700G, 15 GB RAM, **sem GPU dedicada** → tudo roda em CPU.

### `local_search` — use como PRIMEIRA opção

Busca semântica sobre o índice de embeddings (`nomic-embed-text`). Encontra por
significado, não por texto literal: "cálculo de honorários por percentual" acha o
código mesmo sem essas palavras aparecerem.

- **~4s por busca, custo zero de token**
- Prefira a Grep e a abrir arquivos quando a pergunta for "onde está X?"
- Devolve `arquivo:linha` — leia só o trecho que interessa
- **Confie no top-1/top-2; a cauda é ruído.** Os scores ficam colados
  (0.70 vs 0.68), então score não serve de corte.
- Para perguntas sobre código, filtre: `path_filter: "src/lib|src/components"`.
  Sem filtro, as páginas de marketing em `src/app/servicos/**` poluem.

Índice desatualizado é o único cuidado: rode `local_index` depois de mudanças
grandes (é incremental, só reprocessa o que mudou).

### `local_ask` / `local_digest` / `local_git_review` — use com parcimônia

Rodam o `deepseek-coder-v2:16b` (MoE, ~2,4B parâmetros ativos por token) em CPU:
girando em torno de **~10 tokens/s**, ~60s para uma resposta de tamanho médio,
mais na primeira chamada (carregar 8,9 GB do disco). Não é interativo.

Trocado de `qwen2.5-coder:7b` em 2026-08-14 (respostas de qualidade muito
superior no mesmo hardware). Contrapartida: com o modelo carregado a RAM livre
cai para menos de 1 GB — por isso `OLLAMA_KEEP_ALIVE` está em `10m` (era `30m`),
para não segurar a máquina sob pressão de memória depois do uso. Se a máquina
travar/ficar lenta durante essas chamadas, feche apps pesados (Docker Desktop,
muitas abas do navegador) antes de rodar.

- `local_git_review` → triagem de diff e mensagem de commit (bom custo-benefício)
- `local_digest` → reconhecer módulo desconhecido; **avise antes**, `max_files<=8`
- `local_ask` → só quando a leitura direta custaria mais de ~5k tokens

### Não delegue ao modelo local

- Decisões de arquitetura e trade-offs
- Edição de código (introduz regressões sutis)
- Precisão em Prisma / Next.js App Router

### Regra prática

`local_search` é quase sempre vantajoso — rápido e grátis. Já as ferramentas de
geração (deepseek-coder-v2:16b) só compensam quando substituem a leitura de
bastante código; abaixo de ~5k tokens, ler direto é mais rápido _e_ mais confiável.

## Manutenção do índice

    ollama pull nomic-embed-text          # embeddings (274 MB)
    ollama pull deepseek-coder-v2:16b     # geração (8,9 GB)

Índice em `~/.claude/local-agent/index/`, um par `.meta.json` + `.vec.bin` por
projeto. Reconstrução total ~30 min; incremental, segundos. `package-lock.json`,
minificados e `src/generated/` ficam de fora de propósito.

## Telas, componentes, acessibilidade e segurança

Antes de criar algo em `src/components/`, procure o que já existe e reutilize. Duplicar é o caminho mais comum para telas que se comportam de formas diferentes.

- **Processo e cliente:** use `ProcessIdentity` e `ProcessNumberCopy` (`src/components/painel/identificacao/`, com exemplos no README). O cliente vem em destaque, o CNJ é secundário e sempre copiável. Não formate nem renderize o CNJ à mão. Em `<select>` o CNJ fica só como texto.
- **Três estados do cliente, nunca misturados:** nome visível, **Cliente não vinculado** e **Cliente com acesso restrito**. Cliente restrito não envia o nome para o navegador: o servidor decide (`src/lib/processos/client-visibility.ts`). Nunca deduza o cliente do nome das partes ou do texto de uma comunicação.
- **Sem N+1:** traga o nome do cliente na mesma consulta do processo ou em uma consulta em lote para a página inteira.
- **Aprendizado:** orientação nova usa `HelpHint` e o catálogo do Guia Inteligente (`docs/legispro/GUIA-INTELIGENTE.md`). Aprendizado nunca vale como aceite de termo ou consentimento.
- **Permissões:** toda lista e todo número seguem o escopo do recurso (RBAC), no servidor, na própria consulta. Ver o processo não implica ver o cliente, o financeiro nem os documentos dele.
- **Acessibilidade:** controle interativo é `button` ou `a`, com nome acessível, foco visível e uso por teclado (Tab, Enter, Espaço, Esc). Área de toque de 44 px (amplie a área clicável sem aumentar o ícone). Estado que muda (ex.: "Copiado") vai em `role="status"`. Não ponha botão dentro de botão. Controle dentro de card clicável ou arrastável não pode abrir o card nem iniciar arraste.
- **Dado inferido de texto** (por exemplo, audiência indicada numa comunicação) aparece como **aguardando confirmação**, com fonte e trecho, e só vira registro quando uma pessoa confere e salva. Nunca crie audiência ou prazo sozinho e nunca invente dado ausente.
- **Dados reais:** exemplos, testes e documentação usam dados fictícios. Não envie dado de cliente a serviço externo.
- **Validação de tela:** mudança visível se confere no navegador (clique, teclado e celular), não só em teste de unidade.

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
