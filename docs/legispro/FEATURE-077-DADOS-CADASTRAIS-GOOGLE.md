# Feature-077 — Dados cadastrais do teste pelo Google (espelho)

Plano completo: `docs/features/Feature-077-dados-cadastrais-google.md` no
repositório da LeadForge. Os dados do titular (nome completo, CPF/CNPJ,
telefone, data de nascimento e endereço) moram na LeadForge. O LegisPro só
mostra o popup e envia o que a pessoa preencheu, servidor a servidor.

## Quando o popup abre

- Só para o **titular** (`membershipRole === "owner"`), pessoa, fora do modo
  suporte e com o escritório fora do somente leitura.
- Teste ativo com `Tenant.trialEndsAt` no futuro e **48 h ou menos** para
  vencer (`src/lib/platform/registration-prompt.ts`).
- A LeadForge responde `signupVia === "google"` e `profileComplete === false`
  (`GET /api/platform/legispro/dados-cadastrais`).
- Nunca por cima de outra janela: espera ela fechar. Tem prioridade sobre o
  lembrete da data de nascimento (marca `data-registration-prompt`).
- "Preencher depois" (ou Esc) esconde por 12 h neste navegador (cookie
  `lp_dados_cadastrais_depois`). Não bloqueia o uso.

## Onde está

| Peça                          | Arquivo                                                                             |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| Montagem no painel            | `src/app/painel/(protected)/layout.tsx`                                             |
| Popup                         | `src/components/painel/RegistrationDataPromptDialog.tsx`                            |
| Rota do painel (GET/PUT/POST) | `src/app/api/painel/dados-cadastrais/route.ts`                                      |
| Elegibilidade                 | `src/lib/platform/registration-prompt-eligibility.ts`                               |
| Ponte                         | `fetchRegistrationData` / `putRegistrationData` em `src/lib/ia/leadforge-client.ts` |

Ao salvar, a data de nascimento também é gravada no `User.birthDate` local,
se estiver vazia. Depois que o teste vence, o caminho é o `/checkout` da
LeadForge, que exige os mesmos dados antes do pagamento.

A busca por CEP roda no navegador (ViaCEP). Por isso `https://viacep.com.br`
entrou no `connect-src` da CSP (`next.config.ts`). Antes ela era bloqueada,
inclusive no cadastro de cliente e no atendimento.
