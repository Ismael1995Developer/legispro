# Legado `erp-juridico` — o que portar para o Legispro

O `erp-juridico` (repositório `legispro-legacy`, NestJS + Next) foi unificado
aqui em 2026-11-12 e a pasta local apagada. O histórico completo está no
bundle Git guardado fora do repositório (`Projetos/_preservacao/2026-11-12-erp-juridico/`)
e no GitHub `legispro-legacy`. **Não se copia código NestJS/Stripe/docker/CI**:
porta-se módulo a módulo, no padrão do Legispro (Next + Prisma, `tenantId`
obrigatório). Aqui ficam a documentação e os seeds de referência.

## O que veio para esta pasta

- `backend/` — especificações de API, regras e integração (automações,
  checklists, regras de risco, CRM, calendário, financeiro, modelos de
  documento, personalização, usuários e permissões).
- `seeds/seed-process-classes.ts`, `seed-process-events.ts` — taxonomia
  processual (classes e eventos). Converter para JSON como
  `prisma/seed-system-options.json`.
- Docs de negócio: regras jurídicas, segurança/LGPD, autenticação, escopo,
  roadmap, funcionalidades futuras, branding.

## Só existe no legado (candidatos a portar)

| Módulo | Onde está no bundle (`apps/…`) | Observação |
| ------ | ------------------------------ | ---------- |
| Recuperação de senha | `erp-backend/src/modules/auth`, páginas `recuperar-senha`/`resetar-senha` | O Legispro não tem. Prioridade alta |
| Perícias e peritos | `erp-backend/src/modules/calendar` (experts, expertises) | Modelos Expert, Expertise |
| Tarefas e atividades | `modules/activities`, modelo Task | Hoje só Reminder |
| Metas e indicadores | modelo Goal, `erp-frontend/src/app/dashboard/goals` | Backend do legado vazio |
| Alertas e presença | `modules/alerts`, `modules/presence` | |
| Classes e eventos processuais | `prisma/seed-process-*`, `process-classes`, `process-events` | Taxonomia |
| Contas a pagar/receber com parcelas | `modules/financial` | Avaliar frente ao `FinancialEntry` |
| Limites de plano, uso, add-ons | `modules/billing` (plan-limits, usage-tracking, addons) | Referência para Entitlements; descartar Stripe |
| Automações, checklists, regras de risco | docs em `backend/` | UI do legado sem backend |

## Descartado

NestJS (`main.ts`, guards), Stripe, `docker/*.yml`, `.github`, migrations (3,
outro modelo), módulos vazios, `src/sections/*`, `next-auth`, login em
localStorage, superadmin (substituído pelo Platform Master + painel LeadForge).
