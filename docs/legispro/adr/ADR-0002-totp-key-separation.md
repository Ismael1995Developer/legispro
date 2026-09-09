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

## Revisão 1 — validação de força mínima (PR #7, mesma consolidação — superada pela Revisão 2)

A versão original desta correção validava só a **presença** de `TOTP_ENCRYPTION_KEY`, não sua **força** — um valor curto (ex.: `"abc"`) passaria despercebido. Corrigido então para exigir mínimo de **32 bytes** (`Buffer.byteLength(secret, "utf8")`, nunca `.length`). `TOTP_ENCRYPTION_KEY_FILE` passou a ser documentado explicitamente em `.env.example` como a forma preferencial em produção.

## Revisão 2 — Base64 canônico de 32 bytes, sem scrypt (Codex review, PR #9 — P2)

A Revisão 1 ainda tinha um problema real, identificado pelo Codex review: **contar bytes não garante entropia**. `"á".repeat(16)` ocupa exatamente 32 bytes em UTF-8 (cada `"á"` é 2 bytes) mas é um único caractere repetido — entropia real de poucos bits, não os 256 que uma chave AES-256 deveria ter. `scryptSync` não resolve isso: é um KDF, não uma fonte de entropia — alimentado com uma entrada previsível, produz uma saída igualmente previsível (mais cara de calcular, não mais forte).

**Decisão revisada**: `TOTP_ENCRYPTION_KEY` deixa de ser "uma string de N bytes" e passa a ser, estritamente, **32 bytes aleatórios codificados em Base64 canônico** — o formato exato de `openssl rand -base64 32`, nunca uma senha/frase humana. A validação:

1. Rejeita qualquer caractere fora do alfabeto Base64 padrão antes de tentar decodificar.
2. Decodifica e **recodifica**, comparando com o valor original (round-trip) — pega o caso clássico de padding não-canônico que `Buffer.from(x, "base64")` do Node tolera silenciosamente (`"AB=="` decodifica para o mesmo byte que `"AA=="`, só esta última é a forma canônica com bits de padding zerados).
3. Exige `decoded.length === 32` — não "pelo menos".
4. Usa os 32 bytes decodificados **diretamente** como chave AES-256-GCM — `scryptSync` foi **removido** do caminho TOTP. Como a entrada agora é genuinamente aleatória (não mais texto de comprimento variável precisando ser normalizado), a etapa de derivação deixou de ter função. Sem custo de migração: não existe segredo TOTP real cifrado em produção (2FA nunca ativado), então não há ciphertext no formato antigo a preservar.

AES-256-GCM, IV aleatório de 12 bytes, `authTag`, prefixo `enc:v1:` — inalterados. Mensagem de erro nunca inclui o valor rejeitado (só o formato exigido). Trim aplicado só nas bordas do valor lido (cobre newline final de secret file), nunca em espaço interno — que já reprovaria a checagem de alfabeto de qualquer forma.
