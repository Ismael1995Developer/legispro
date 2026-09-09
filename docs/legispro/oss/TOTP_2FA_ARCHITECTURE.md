# Arquitetura — 2FA/TOTP (OSS-A7)

> **Status: FUNDAÇÃO. Nada disto está ativo em produção.**
> Nenhuma migration foi criada, nenhuma rota de API foi adicionada, nenhuma
> tela foi alterada. Este documento e o código em `src/lib/auth/totp/`
> existem para serem revisados por humano e, só depois disso, ligados a uma
> migration + rotas + UI numa fase separada.

Escrito e revisado diretamente por Claude (não delegado ao modelo local) —
autenticação é a área mais sensível do sistema, e otplib@13 tem uma API
completamente diferente de tutoriais/exemplos de versões antigas da
biblioteca, então cada decisão abaixo foi verificada contra o código-fonte
instalado (`node_modules/otplib`, `node_modules/@otplib/*`), não contra
memória de treinamento.

## 1. Onde isto se encaixa no modelo existente

`User` (`prisma/schema.prisma:120`) é a identidade de login — global, não
por tenant (quem tem múltiplos tenants usa o mesmo login em todos, via
`TenantMembership`). 2FA protege o _login_, não um tenant específico, então
a credencial TOTP pertence ao `User`, no mesmo nível que `passwordHash`.

## 2. Schema proposto (NÃO aplicado)

Duas tabelas novas, **não** campos soltos em `User` (o model já é grande e
uma tabela dedicada cascade-deleta de forma natural e mantém o estado
"nunca confirmado" fora do `User`):

```prisma
model UserTotpCredential {
  id          Int       @id @default(autoincrement())
  userId      Int       @unique
  user        User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  /// Segredo TOTP cifrado em repouso (AES-256-GCM) — nunca texto puro no
  /// banco. Formato "enc:v1:iv:tag:ciphertext" (ver totp/crypto.ts).
  secretEnc   String

  /// PENDING = gerado mas nunca confirmado com um código válido (não conta
  /// como 2FA ativo, nunca é cobrado no login). ACTIVE = confirmado, exigido
  /// no login. DISABLED = já foi ACTIVE, usuário/admin desativou depois
  /// (mantém histórico em vez de apagar a linha).
  status      String    @default("PENDING")

  activatedAt DateTime?
  disabledAt  DateTime?

  /// Proteção contra replay (RFC 6238 §5.2): nenhum código com timeStep <=
  /// este valor é aceito de novo, mesmo dentro da mesma janela de
  /// epochTolerance. Atualizado a cada verificação bem-sucedida.
  lastTimeStepUsed Int?
  lastUsedAt       DateTime?

  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  recoveryCodes UserTotpRecoveryCode[]

  @@index([status])
}

model UserTotpRecoveryCode {
  id           Int                @id @default(autoincrement())
  credentialId Int
  credential   UserTotpCredential @relation(fields: [credentialId], references: [id], onDelete: Cascade)

  /// bcrypt (mesmo `hashPassword` de auth.ts) — nunca texto puro após a
  /// geração. O código em si só existe em memória no momento em que é
  /// mostrado ao usuário (uma vez, na confirmação do 2FA).
  codeHash     String
  usedAt       DateTime?
  createdAt    DateTime           @default(now())

  @@index([credentialId])
}
```

Por que não reaproveitar `sessionsInvalidatedAt`/`mustChangePassword` (já em
`User`) para algo do fluxo de 2FA: são mecanismos de outra feature (revogar
sessão, forçar troca de senha) — misturar responsabilidades ali criaria
acoplamento que a tabela dedicada evita.

## 3. Segredo em repouso — `src/lib/auth/totp/crypto.ts`

AES-256-GCM, chave de exatamente 32 bytes lida diretamente (sem derivação —
ver revisão abaixo) de um segredo **dedicado**, `TOTP_ENCRYPTION_KEY`
(arquivo preferido via `TOTP_ENCRYPTION_KEY_FILE`, mesmo padrão de leitura
de `JWT_SECRET`). O segredo precisa ser Base64 canônico de exatamente 32
bytes aleatórios (`openssl rand -base64 32`) — não uma senha/frase humana.

> **Revisão CONS-02 (consolidação, corrigida após a fundação original).**
> A primeira versão desta função derivava a chave do `JWT_SECRET` já
> obrigatório, evitando uma env var nova — mesma técnica de
> `src/lib/integracoes/crypto.ts` (que cifra `client_secret`/
> `refresh_token` do Google), com um `KEY_INFO` próprio para separação de
> domínio. Revisão crítica explícita (não aceitar a decisão só porque os
> testes passavam) encontrou um problema real: `JWT_SECRET` já serve para
> assinar/verificar sessão E o "state" OAuth do Google E (por derivação) a
> chave de segredos do Google — acrescentar TOTP a essa mesma derivação
> significa que **rotacionar `JWT_SECRET` (o procedimento correto após
> qualquer suspeita de comprometimento) invalidaria silenciosamente todo
> segredo TOTP já cifrado**, ao mesmo tempo que derruba toda sessão e
> quebra os segredos do Google — e não haveria como rotacionar só a chave
> TOTP sem esse efeito colateral. Viola diretamente o requisito de
> "rotação futura possível" desta fase. Corrigido trocando a origem da
> chave para um segredo dedicado — ver `docs/legispro/adr/ADR-0002-totp-key-separation.md`
> para a decisão completa (alternativas consideradas, consequências).

Duas diferenças deliberadas em relação a `integracoes/crypto.ts`:

1. **Chave de origem independente** (`TOTP_ENCRYPTION_KEY`, não
   `JWT_SECRET`) — comprometer/rotacionar uma nunca afeta a outra, sem
   depender só de um `KEY_INFO` distinto sobre a mesma entrada.
2. **Sem fallback de texto puro no decrypt.** `integracoes/crypto.ts`
   precisa aceitar valores legados não cifrados (dado real já existia antes
   da criptografia existir). Segredo TOTP é 100% novo — não existe dado
   legado para ser compatível, então `decryptTotpSecret` **falha alto**
   (`throw`) se o valor não estiver no formato `enc:v1:...`, em vez de
   devolver o valor cru como se fosse um segredo válido. Fail-closed é a
   escolha certa aqui: um bug que gravasse o segredo sem cifrar nunca
   passaria despercebido tratando-o como válido.

> **Revisão da revisão, primeira rodada (PR #7, mesma consolidação —
> superada pela rodada seguinte).** `TOTP_ENCRYPTION_KEY` era validado só
> quanto à presença, não à força. Corrigido então para exigir mínimo de 32
> **bytes** (`Buffer.byteLength`, não `.length`) — mas essa correção ainda
> tinha um problema: contar bytes não garante entropia. `"á".repeat(16)`
> ocupa exatamente 32 bytes em UTF-8 e passaria nessa checagem, apesar de
> ser um único caractere repetido — entropia real de poucos bits, não 256.
>
> **Revisão da revisão, segunda rodada (Codex review, PR #9 — P2).**
> `scryptSync` não fabrica entropia que não existe na entrada: alimentado
> com um segredo previsível, produz uma chave derivada igualmente
> previsível. Corrigido substituindo toda a política: `TOTP_ENCRYPTION_KEY`
> deixa de ser "uma string de N bytes" e passa a ser, estritamente, **32
> bytes aleatórios codificados em Base64 canônico** — o formato de
> `openssl rand -base64 32`, nunca uma senha/frase. `decodeCanonicalBase64Key()`
> decodifica e **recodifica**, comparando com o valor original — pega tanto
> caractere fora do alfabeto Base64 quanto o caso clássico de padding
> não-canônico que `Buffer.from()` tolera silenciosamente (ex.: `"AB=="`
> decodifica pro mesmo byte que `"AA=="`, só esta última é a forma
> canônica). Como a entrada agora É genuinamente 32 bytes aleatórios (não
> mais texto de comprimento variável),`scryptSync` foi **removido** deste
> caminho — os 32 bytes decodificados são usados diretamente como chave
> AES-256-GCM. Sem custo de migração: não existe segredo TOTP real cifrado
> em produção (2FA nunca foi ativado), então não há ciphertext antigo desse
> formato a preservar. Mensagem de erro nunca inclui o valor rejeitado.
> `TOTP_ENCRYPTION_KEY_FILE` continua preferencial em produção (mesmo
> raciocínio de `JWT_SECRET_FILE` — o valor de um arquivo não aparece em
> `docker inspect`/`ps`); só espaço em branco nas bordas (ex.: newline final
> de secret file) é removido antes de validar — nunca espaço interno.

Módulo **não reaproveita** `integracoes/crypto.ts` como dependência
compartilhada — decisão deliberada de manter a área de autenticação
auditável sozinha, sem acoplamento com o módulo de integrações Google. O
padrão é o mesmo (mesmas ~15 linhas, comparáveis lado a lado); a duplicação
é pequena e intencional.

`getTotpEncryptionKeyMaterial()` só lança quando de fato chamada (uso real
de `encryptTotpSecret`/`decryptTotpSecret`) — **não** foi adicionada ao
check de boot em `instrumentation.ts`. Como `TOTP_2FA_ENABLED` continua
`false` por padrão e nenhuma rota ainda chama essas funções, exigir a
variável no boot de todo ambiente (inclusive produção, hoje sem 2FA)
quebraria o boot sem necessidade real — a exigência só aparece quando/se
TOTP for de fato ativado.

## 4. Geração/verificação do código — `src/lib/auth/totp/secret.ts`

Envolve `otplib@13.5.0`. A API v13 é uma reescrita completa (plugins de
crypto/base32) em relação às versões `~11`/`~12` mais comumente vistas em
tutoriais — usada aqui é a **API funcional de topo** (`generateSecret`,
`generateURI`, `generate`, `verify`, importados de `"otplib"`), que já usa
`NobleCryptoPlugin` + `ScureBase32Plugin` por padrão (implementação em
JS puro, sem depender de `node:crypto` sync — funciona igual em qualquer
runtime). A classe `TOTP` exportada por conveniência **exige** os plugins
explícitos no construtor (não tem default) — por isso não foi usada aqui, a
API funcional é mais simples para este caso de uso.

Parâmetros fixados (não configuráveis por chamador, para todo o sistema
usar o mesmo padrão): `issuer="LegisPro"`, `digits=6`, `period=30s`
(padrão do Google Authenticator/Authy/1Password — qualquer app comum
funciona sem configuração especial).

**Tolerância de relógio (clock skew)**: `epochTolerance: [30, 0]` — aceita
um código até 30s "atrasado" (relógio do celular um pouco atrás do
servidor), mas **nunca um código do futuro** (`[past, future] = [30, 0]`).
É a leitura literal da RFC 6238 §5.2 ("transmission delay"): um código só
pode ter sido gerado no passado por definição, tolerar futuro só ajudaria
um atacante testando o próximo código antes de ele valer.

**Replay**: `afterTimeStep` (passado pelo chamador com o
`lastTimeStepUsed` gravado na última verificação bem-sucedida) impede reuso
do mesmo código dentro da janela de tolerância — sem isso, alguém que
capturasse o código digitado (ombro, log, proxy) teria ~30-60s para
reutilizá-lo.

## 5. QR Code — `src/lib/auth/totp/qrcode.ts`

`qrcode@1.5.4` + `@types/qrcode@1.5.6` (pacote não populariza `.d.ts`
próprios — `@types/qrcode` é a fonte oficial do DefinitelyTyped, MIT,
zero vulnerabilidades OSV, adicionado nesta fase como devDependency).
`toDataURL(otpauthUri)` gera um PNG base64 inline (`data:image/png;...`) —
nunca sobe a imagem a lugar nenhum, nunca grava em disco: o app cliente
(chamador desta função) decide onde exibir.

## 6. Códigos de recuperação — `src/lib/auth/totp/recovery-codes.ts`

8 códigos de uso único, formato `XXXX-XXXX` (alfanumérico maiúsculo, sem
caracteres ambíguos — sem `0/O/1/I`), gerados com `crypto.randomInt`
(mesma fonte seguraaleatória usada pelo resto do sistema, não `Math.random`).

Mostrados ao usuário **uma única vez**, no momento da confirmação do 2FA —
depois disso só existe o hash (`bcrypt`, reaproveitando `hashPassword` de
`auth.ts` — mesmo custo/algoritmo já usado para senha, sem introduzir uma
segunda biblioteca de hash). Cada código é consumido (`usedAt` gravado) na
primeira vez que funciona; uma segunda tentativa com o mesmo código falha
mesmo que o hash bata.

## 7. Fluxo de ativação — `src/lib/auth/totp/service.ts`

Contrato de persistência (`TotpPersistencePort`) definido como _interface_
em `types.ts` — a fundação não chama Prisma diretamente em nenhum lugar
(nenhuma migration existe ainda para chamar). Quando a migration for
aplicada numa fase futura, uma implementação concreta
`PrismaTotpPersistence` satisfaz essa interface sem o serviço mudar uma
linha. Os testes usam uma implementação em memória (fake), nunca um banco
real.

Passos (`startTotpEnrollment` → `confirmTotpEnrollment`):

1. **`startTotpEnrollment(userId, accountLabel)`** — gera um segredo novo,
   cifra, grava como `status=PENDING` (cria ou substitui um PENDING
   anterior não confirmado — nunca sobrescreve um `ACTIVE`, ver guarda
   abaixo). Devolve `{ otpauthUri, qrCodeDataUrl }`. **Não mexe** no estado
   de 2FA efetivo do usuário — ninguém é afetado até a confirmação.
2. Usuário escaneia o QR, digita o código gerado pelo app autenticador.
3. **`confirmTotpEnrollment(userId, token)`** — busca o `PENDING`, decifra,
   verifica o token. **Só se `valid === true`** o status vira `ACTIVE`
   (`activatedAt` gravado) — nunca marcado ativo antes dessa validação
   (exigência explícita do escopo desta fase). Gera e devolve os 8 códigos
   de recuperação **em texto puro, só nesta resposta** — o chamador é
   responsável por mostrá-los uma vez e nunca logá-los (ver `logging/redact.ts`,
   que já teria redigido `recoveryCodes`/`code` por nome de campo caso
   passassem por `createLogger`, mas o certo é nem chegar perto de um log).
4. **`verifyTotpLogin(userId, token)`** — usada num login futuro (fora de
   escopo aqui): só considera credenciais `ACTIVE`; tenta o TOTP primeiro,
   se inválido tenta como código de recuperação; em qualquer sucesso
   atualiza `lastTimeStepUsed`/`lastUsedAt` ou consome o código de
   recuperação.
5. **`disableTotp(userId)`** — marca `DISABLED` (não apaga a linha —
   histórico auditável de quando 2FA esteve ativo).

**Guarda explícita**: iniciar um novo enrollment (`startTotpEnrollment`)
enquanto já existe uma credencial `ACTIVE` **lança erro** — trocar de
segredo exige desativar o 2FA atual primeiro (fluxo explícito, nunca uma
substituição silenciosa que um atacante com sessão já aberta pudesse usar
para "trocar" o segundo fator da vítima sem senha).

## 8. Feature flag — `src/lib/auth/totp/feature-flag.ts`

`TOTP_2FA_ENABLED` (env var, `.env.example`) — **default `false`/ausente =
desativado**. Hoje nada lê essa flag além do próprio helper
`isTotpFeatureEnabled()` (nenhuma rota, nenhuma UI, ninguém wireado) — ela
existe para a fase que ligar isto a rotas reais ter um único ponto para
decidir "mostrar a opção de 2FA ou não", sem precisar re-auditar o serviço.

**Nenhum usuário existente é migrado/ativado automaticamente por nada
neste código** — não há script de backfill, não há migration, não há
default que ligue 2FA para ninguém.

## 9. Rate limiting (nota — não implementado nesta fase)

`src/lib/rate-limit.ts` já existe e já protege `/api/auth/login` (`BUG-007`
— `isRateLimited(key, windowMs, max)`, em memória por processo). A fase que
expuser `confirmTotpEnrollment`/`verifyTotpLogin` numa rota de API deve
aplicar o mesmo padrão **na rota**, não no serviço (mantém o serviço puro e
testável sem depender de `NextRequest`):

```ts
if (isRateLimited(`totp:verify:${userId}`, 10 * 60 * 1000, 8)) { ... 429 ... }
```

Recomendação de limite: **8 tentativas / 10 minutos por `userId`** (mesma
janela do login; menor teto que os 20/IP do login porque aqui o alvo já é
uma conta específica, não um IP compartilhado). Sem isto wireado, um código
de 6 dígitos tem 1/1.000.000 de chance por tentativa — insuficiente sozinho
contra tentativas ilimitadas.

## 10. LGPD

- Segredo TOTP: dado sensível de segurança, nunca em texto puro em repouso
  (§ 3) nem em log (`redactSensitive` já corta por nome de campo qualquer
  `secret`/`token`/`code` que acidentalmente chegasse a um `createLogger`).
- Códigos de recuperação: mesma classificação — hash, nunca texto puro após
  a exibição única.
- QR code: contém o segredo em texto claro dentro da URI `otpauth://` — por
  isso é gerado sob demanda (nunca persistido como imagem) e deve trafegar
  só por canal autenticado (a rota que vier a expor isto precisa exigir
  sessão válida do próprio usuário, nunca um endpoint público).
- Nenhum dado de terceiro é enviado a serviço externo — toda a geração
  (segredo, QR, verificação) é local, sem chamada de rede.

## 11. O que NÃO existe ainda (explícito, para não ser assumido em revisão)

- Migration do Prisma (schema acima é proposta, não aplicada).
- Rotas de API (`/api/painel/perfil/2fa/...` ou equivalente).
- UI (tela de configuração, modal de QR code, campo de código no login).
- Rate limiting wireado (só documentado, § 9).
- Qualquer ativação automática para usuário existente.
- Bloqueio de login por 2FA pendente (o próprio `getCurrentUser()`/`auth.ts`
  não foi tocado nesta fase).
