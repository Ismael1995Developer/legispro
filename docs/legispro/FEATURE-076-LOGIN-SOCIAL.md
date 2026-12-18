# Feature-076 — Login social (espelho)

Plano completo e andamento: `docs/features/Feature-076-login-social.md` no
repositório da LeadForge. A LeadForge é a identidade central: ela faz o login
e o cadastro com Google e Microsoft, decide o teste e o plano, e entrega o
titular ao escritório pelo token `owner` (Feature-033.D2). O LegisPro só mostra
os botões e recebe o titular como já recebe hoje.

## Decisões do dono (2026-12-18)

- Identidade centralizada na LeadForge. O login social no LegisPro vale para o
  **titular** do escritório. A equipe convidada continua com e-mail e senha. O
  OIDC nativo para a equipe fica para uma fase 2 opcional, em outra feature.
- Microsoft com contas pessoais e corporativas.
- Conta externa identificada por emissor + identificador estável do provedor.
  Domínio corporativo não comprova a titularidade do e-mail.
- Master, equipe interna e agentes de IA não usam login social.

## Estado atual (auditoria de 2026-12-18)

| Item                  | Estado                                                                                                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticação          | Própria (`src/lib/auth.ts`, `src/lib/auth/session-token.ts`): JWT com `jti`, `SessionRevocation`, cookie `blog_session`                                                |
| Login                 | `src/app/api/auth/login/route.ts`: hash fictício contra enumeração, trava com código por e-mail após 3 erros, Turnstile, `accessBlockForUser`, agente de IA recusado   |
| MFA                   | Não ativo: `src/lib/auth/totp/*` atrás de `TOTP_2FA_ENABLED` (padrão desligado), sem rota                                                                              |
| Entrada do titular    | `/painel/login/leadforge` → `leadforgeEntryUrl` → LeadForge `/api/saas/legispro/entrar` → token `owner` (HMAC, 5 min, uso único em `OwnerEntry`) → `consumeOwnerToken` |
| Link na tela de login | **Não existe.** A rota `/painel/login/leadforge` não é referenciada por nenhuma tela; a 076.8 cria o primeiro ponto de entrada visível                                 |
| Google                | O cliente OAuth atual serve só à Agenda (`src/lib/integracoes/google.ts`) e **não** é reaproveitado no login                                                           |

## O que muda aqui (076.8)

| Mudança                                                                                                                                                                                           | Observação                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| "Continuar com Google" e "Entrar com a Microsoft" na tela de login (`src/app/painel/login/`), acima do formulário, com o texto "Para o titular do escritório. A equipe entra com e-mail e senha." | Componente `SocialSignInButtons` em `src/components`, com os mesmos estados e a acessibilidade da LeadForge |
| `/painel/login/leadforge?via=google\|microsoft`: `via` em lista fechada, repassado a `leadforgeEntryUrl`. Valor fora da lista é ignorado                                                          | Nunca vira redirecionamento aberto                                                                          |
| Flag `SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED` (padrão desligado): sem ela, os botões não aparecem                                                                                                     | Ligada só depois da LeadForge                                                                               |

Não muda: nenhuma migration; login com senha, trava, Turnstile, revogação de
sessão, `accessBlockForUser`, RBAC por escritório (`TenantMembership`),
bloqueio de agente de IA e o "defina sua senha" da 074.11. O escritório
continua vindo do `tenantSlug` do token `owner`.

## Validação prevista

- Unitário: `via` aceito só em lista fechada; botões ocultos com a flag
  desligada.
- E2E (provedor simulado na LeadForge): login do LegisPro → LeadForge →
  escritório.
- Navegador: desktop, celular e teclado.

## Andamento

| Data       | Etapa | Entregue                    | Observação                                                                                                                                                                                                                           |
| ---------- | ----- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-18 | 076.0 | Este espelho (só documento) | Branch a partir de `origin/main` (`373caed`)                                                                                                                                                                                         |
| 2026-12-18 | 076.3 | Nada no LegisPro            | Na LeadForge, o teste grátis passa a ser um por pessoa (e-mail e contas Google/Microsoft) e fica indisponível até o backfill do registro. Quem já usou recebe "já usado" e pode assinar; o escritório chega pelo mesmo token `owner` |
