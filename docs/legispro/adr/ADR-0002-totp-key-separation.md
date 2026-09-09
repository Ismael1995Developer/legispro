# ADR-0002 — TOTP: chave de criptografia dedicada, separada de JWT_SECRET

**Status:** Aceito (09/09/2026, CONS-02)

## Contexto

A fundação de 2FA/TOTP (`src/lib/auth/totp/`, fase OSS-A7) cifra o segredo TOTP em repouso com AES-256-GCM. A primeira versão derivava a chave via `scryptSync(JWT_SECRET, KEY_INFO, 32)` — mesma técnica de `src/lib/integracoes/crypto.ts` (que já cifra segredos do Google), evitando uma env var nova obrigatória.

Revisão crítica explícita desta fase de consolidação (instrução: não aceitar a decisão automaticamente só porque os testes passavam) identificou um problema real de **acoplamento de rotação**: `JWT_SECRET` já serve simultaneamente para (1) assinar/verificar o JWT de sessão, (2) o "state" OAuth do Google, e (3) — por derivação — a chave de segredos do Google. Acrescentar o segredo TOTP à mesma derivação significa que **rotacionar `JWT_SECRET`** (o procedimento correto após qualquer suspeita de comprometimento, ou higiene periódica) **invalidaria silenciosamente todo segredo TOTP já cifrado**, ao mesmo tempo em que derruba toda sessão ativa e quebra os segredos do Google. Não havia como rotacionar a chave TOTP isoladamente, nem como rotacionar `JWT_SECRET` sem uma estratégia de re-cifragem simultânea de TOTP e Google — violação direta do requisito explícito desta fase ("rotação futura possível").

## Opções consideradas

- **A — Manter derivação de `JWT_SECRET`** (`KEY_INFO` distinto por domínio). Sem env var nova, mas com o problema de rotação acima — inaceitável dado o requisito explícito.
- **B — Segredo dedicado `TOTP_ENCRYPTION_KEY`**, mesmo padrão de leitura já usado por `JWT_SECRET` (`readSecretFromFileOrEnv` — arquivo preferido, env como fallback). Uma env var nova, mas rotação de cada segredo passa a ser independente.
- **C — HKDF ou derivação hierárquica de um único segredo raiz** para todos os usos (sessão, Google, TOTP). Resolveria rotação por sub-chave em teoria, mas exigiria reescrever `getJwtSecret()`/`integracoes/crypto.ts` também — escopo muito maior que "corrigir a fundação do TOTP", fora do pedido desta fase.

## Decisão

**Opção B.** `TOTP_ENCRYPTION_KEY` (`TOTP_ENCRYPTION_KEY_FILE` preferido) — obrigatório, mas **só exigido de forma lazy**, no momento em que `encryptTotpSecret`/`decryptTotpSecret` é de fato chamada — não adicionado ao check de boot eager em `instrumentation.ts`. Como `TOTP_2FA_ENABLED` continua `false` por padrão e nenhuma rota ainda usa essas funções, isso evita quebrar o boot de qualquer ambiente existente (produção incluída) só por causa de uma feature ainda desativada.

Custo aceito (uma env var nova) julgado correto porque **não existe nenhum segredo TOTP real cifrado em produção ainda** — este é exatamente o momento de corrigir a chave de origem, antes de existir qualquer dado real que precisasse de uma migração de re-cifragem depois.

## Consequências

- **Ganho**: `TOTP_ENCRYPTION_KEY` pode rotacionar sem afetar sessões ativas nem os segredos do Google, e vice-versa — compartimentalização real, não só nominal (`KEY_INFO` distinto sozinho não bastava, porque a ENTRADA continuava sendo o mesmo segredo).
- **Custo**: uma variável de ambiente a mais para operar quando/se 2FA for ativado (documentada em `.env.example` com instrução de geração — `openssl rand -base64 32`).
- **Não decidido aqui**: rotação de `integracoes/crypto.ts` (segredos do Google) para o mesmo padrão de chave dedicada — fora do escopo desta revisão, que era especificamente sobre TOTP; fica registrado como candidato a uma ADR futura se o mesmo raciocínio for considerado necessário lá.

## Revisão — validação de força mínima (PR #7, mesma consolidação)

A versão original desta correção validava só a **presença** de `TOTP_ENCRYPTION_KEY`, não sua **força** — um valor curto (ex.: `"abc"`) passaria despercebido até o dia em que alguém tentasse de fato ativar 2FA com uma chave fraca. Corrigido: `getTotpEncryptionKeyMaterial()` agora exige um mínimo de **32 bytes reais** (medidos via `Buffer.byteLength(secret, "utf8")`, nunca `.length` — que conta unidades UTF-16, não bytes, e subestimaria o tamanho verdadeiro de um segredo com caracteres multibyte). Chave abaixo do piso lança antes de qualquer `scryptSync`; a mensagem de erro nunca inclui o valor rejeitado (só a contagem mínima exigida). `TOTP_ENCRYPTION_KEY_FILE` passou a ser documentado explicitamente em `.env.example` como a forma preferencial em produção — mesmo já sendo suportado desde a decisão original (opção B), só não estava exemplificado no arquivo de referência.
