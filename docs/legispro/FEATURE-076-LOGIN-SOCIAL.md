# Feature-076 — Login social (espelho)

Plano completo e andamento: `docs/features/Feature-076-login-social.md` no
repositório da LeadForge. A LeadForge é a identidade central: ela faz o login
e o cadastro com o Google (e, numa liberação futura, a Microsoft), decide o
teste e o plano, e entrega o titular ao escritório pelo token `owner`
(Feature-033.D2). O LegisPro só mostra o botão e recebe o titular como já
recebe hoje.

## Decisões do dono

- 2026-12-18: identidade centralizada na LeadForge. O login social no
  LegisPro vale para o **titular** do escritório. A equipe convidada continua
  com e-mail e senha. O OIDC nativo para a equipe fica para uma fase 2
  opcional, em outra feature.
- 2026-12-18: conta externa identificada por emissor + identificador estável
  do provedor. Domínio corporativo não comprova a titularidade do e-mail.
  Master, equipe interna e agentes de IA não usam login social.
- 2026-12-19: **primeira versão só com Google.** A Microsoft fica no código da
  LeadForge, desligada e sem botão (fora da primeira liberação). O Google só é
  ligado depois da homologação e com autorização.

## Estado antes da 076.8 (auditoria de 2026-12-18)

| Item                  | Estado                                                                                                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticação          | Própria (`src/lib/auth.ts`, `src/lib/auth/session-token.ts`): JWT com `jti`, `SessionRevocation`, cookie `blog_session`                                                |
| Login                 | `src/app/api/auth/login/route.ts`: hash fictício contra enumeração, trava com código por e-mail após 3 erros, Turnstile, `accessBlockForUser`, agente de IA recusado   |
| MFA                   | Não ativo: `src/lib/auth/totp/*` atrás de `TOTP_2FA_ENABLED` (padrão desligado), sem rota                                                                              |
| Entrada do titular    | `/painel/login/leadforge` → `leadforgeEntryUrl` → LeadForge `/api/saas/legispro/entrar` → token `owner` (HMAC, 5 min, uso único em `OwnerEntry`) → `consumeOwnerToken` |
| Link na tela de login | Não existia: a rota `/painel/login/leadforge` não era referenciada por nenhuma tela                                                                                    |
| Google                | O cliente OAuth atual serve só à Agenda (`src/lib/integracoes/google.ts`) e **não** é reaproveitado no login                                                           |

## O que mudou aqui (076.8)

| Mudança                                                                                                                                                                                                                                                                            | Observação                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| "Continuar com o Google" na tela de login (`src/app/painel/login/LoginForm.tsx`), acima do formulário, com o divisor "ou com e-mail" (o aviso "Só para o titular, pela conta LeadForge." saiu a pedido do dono em 2026-12-21). É um link para `/painel/login/leadforge?via=google` | "G" oficial, 44 px de altura, foco visível, "Abrindo o Google…" ao clicar. Sem Microsoft              |
| `leadforgeSocialVias` (`src/lib/platform/leadforge-entry.ts`): lista fechada `["google"]`, só com `SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED=true` **e** `LEADFORGE_BRIDGE_URL` válida. Sem isso, nenhum botão                                                                            | Padrão: desligado                                                                                     |
| `/painel/login/leadforge?via=google`: `via` só vai para a LeadForge se for um provedor oferecido; qualquer outro valor é ignorado (a ponte abre sem `via`)                                                                                                                         | Nunca vira redirecionamento aberto: o destino é sempre a ponte da LeadForge                           |
| A tela de login passou de altura fixa (`h-dvh overflow-hidden`) para altura mínima (`min-h-dvh`)                                                                                                                                                                                   | Onde cabe, fica igual; em tela baixa (320×568) rola em vez de cortar o logo e o "Esqueci minha senha" |

Não muda: nenhuma migration; login com senha, trava, Turnstile, revogação de
sessão, `accessBlockForUser`, RBAC por escritório (`TenantMembership`),
bloqueio de agente de IA e o "defina sua senha" da 074.11. O escritório
continua vindo do `tenantSlug` do token `owner`, e o consumo do token
(`consumeOwnerToken`) é o mesmo.

## Como o titular entra

1. Clica em "Continuar com o Google" no login do LegisPro.
2. A LeadForge recebe `via=google`. Sem sessão, abre o próprio login e começa
   o Google sozinho (só com o Google ligado lá e só a caminho da ponte). Com
   sessão, emite o acesso direto.
3. Na volta do Google, a LeadForge confere a conta (Master, equipe da agência
   e agentes de IA recusados; 2FA exigido quando ligado) e só emite o token
   `owner` para o **titular** do escritório. Quem não é titular cai na página
   do plano da LeadForge; quem não tem conta LeadForge vê "Não encontramos uma
   conta ligada a este acesso".
4. Desistir na tela do Google volta ao login do LegisPro.

Ligar `SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED` só depois de o Google estar ligado
na LeadForge: lá, `via` de provedor desligado é ignorado e o login abre normal.

## Validação (076.8)

- Unitário: lista fechada e flag (`leadforge-entry.test.ts`), a rota com
  `via` (`leadforge/route.test.ts`), botão ausente com a flag desligada e
  presente com ela, antes do formulário intacto (`LoginForm.social.test.ts`).
  Testes unitários do LegisPro: 5.932 passam.
- Navegador (Chrome, `next dev` dos dois sistemas, Google **simulado** na
  LeadForge, banco descartável): tela em 1280×800, 375×667 e 320×568, teclado;
  titular do LegisPro até o token `owner`, conferido (assinatura, `aud`,
  escritório e e-mail) em desktop e celular; não titular, pessoa sem conta
  LeadForge e Master sem token; desistência de volta ao LegisPro; `via`
  adulterado ignorado. A chegada no LegisPro (`/api/platform/owner/enter`,
  código sem mudança e com testes próprios) não foi exercitada com banco do
  LegisPro. Nenhum login real no Google.

## Evidência da 076.9

O primeiro acesso do titular sem senha na LeadForge cria no LegisPro uma conta com hash nulo e troca de senha desligada. O titular entra pela ponte no próprio `/painel/dashboard` e recebe um e-mail de boas-vindas com o link de entrada. A provisão tradicional e a ressincronização de contas existentes preservam suas regras.

As 25 verificações do navegador passaram com Google simulado, incluindo sessão no dashboard em desktop e celular, isolamento entre escritórios e manutenção do acesso por senha da equipe. A homologação real do Google permanece pendente.

## Publicação e rollback da 076.9

O PR #151 integrou a revisão anterior da ponte. Abrir um novo PR do LegisPro para o ajuste de primeiro acesso e a migration, depois atualizar o PR #727 da LeadForge com o novo campo da ponte. Publicar primeiro o novo PR do LegisPro e aplicar `20270105100000_owner_passwordless_076_9` antes da nova LeadForge. Durante rollback, preservar o schema e uma versão que leia hashes nulos enquanto existirem titulares sem senha local. O titular deve chegar ao painel com sessão no escritório correto. Para a homologação real, a FORGE usa um escritório fictício, um cliente Google exclusivo da LeadForge de homologação e a ponte entre os dois ambientes de teste. Conferir a entrada do titular, a desistência e o login por senha da equipe. Registrar somente resultados e versões, sem dados pessoais ou credenciais.

A publicação depende dos gates dos dois projetos, da homologação e da autorização da FORGE. Habilitar a entrada no LegisPro somente depois de validar o Google na LeadForge. Para reverter, desligar primeiro `SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED`, depois o Google na LeadForge. Recarregar a configuração e conferir o login por senha. O checklist completo e o comunicado estão na seção 12 do plano Feature-076 da LeadForge.

## Andamento

| Data                    | Etapa         | Entregue                                                                               | Observação                                                                                                                                                                                                                           |
| ----------------------- | ------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-18              | 076.0         | Este espelho (só documento)                                                            | Branch a partir de `origin/main` (`373caed`)                                                                                                                                                                                         |
| 2026-12-18              | 076.3         | Nada no LegisPro                                                                       | Na LeadForge, o teste grátis passa a ser um por pessoa (e-mail e contas Google/Microsoft) e fica indisponível até o backfill do registro. Quem já usou recebe "já usado" e pode assinar; o escritório chega pelo mesmo token `owner` |
| 2026-12-18 a 2026-12-19 | 076.4 a 076.7 | Nada no LegisPro                                                                       | Na LeadForge: login e cadastro com o Google (cadastro só no teste do LegisPro), segurança da conta, botões e origem no funil. Tudo desligado por padrão                                                                              |
| 2026-12-19              | 076.8         | Botão do Google no login, `via` em lista fechada, flag, tela que rola em vez de cortar | Commit local da 076.8 concluído. Na LeadForge, a ponte aceita `via` e o próprio destino depois do login                                                                                                                              |
