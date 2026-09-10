# ADR-0007 — Separação do site institucional da Karine Paulino Advocacia do runtime do LegisPro

**Status:** Aceito (09/09/2026, LEGISPRO-DECOUPLE-01)

## Contexto

O repositório `Ismael1995Developer/legispro` nasceu como o site institucional/marketing da Karine Paulino Advocacia e evoluiu, ao longo de várias fases, para um SaaS jurídico multi-tenant (Tenant/TenantUnit/TenantMembership/RBAC — ver `docs/legispro/DEPLOYMENT_VPS.md` e as fases 1.1–1.3C). O código do site institucional nunca foi removido: continuava vivendo lado a lado com o produto, e o inventário desta fase (`docs/legispro/decoupling/KARINE_SITE_INVENTORY.md`) confirmou que ele tinha deixado de ser só "conteúdo de marketing inofensivo":

1. **Identidade** — LegisPro é hoje um produto posicionado como independente da identidade institucional da LeadForge Digital; a Karine Paulino Advocacia é a tenant piloto/primeira cliente, não a identidade do software. O runtime continuar respondendo, por padrão, como o site dela (título, SEO, structured data, e-mails assinados em nome dela) contradiz esse posicionamento.
2. **Segurança/multi-tenancy real** — a investigação achou 3 pontos onde a identidade pessoal REAL da Karine (telefone, WhatsApp, OAB, e-mail pessoal, endereço) era usada como *default compilado* em código que atende **qualquer tenant**: `/api/lawyers` (bug cross-tenant confirmado), o e-mail de notificação de agendamento (`OFFICE_EMAIL`/`FIXED_COPY_EMAIL`, ambos com o Gmail pessoal dela como fallback) e o conteúdo padrão dos modelos de documento jurídico (Procuração, Contratos de Honorários) semeados globalmente a cada boot. Nenhum desses era "site institucional" no sentido de marketing — eram bugs de vazamento de identidade entre tenants.
3. **Credencial real hardcoded** — `src/config/env.ts` tinha uma API key do Google Business Profile com valor real, nunca sequer lida em nenhum lugar do código.

## Decisão

1. **O domínio do LegisPro deixa de hospedar um site institucional público.** A rota raiz (`/`) redireciona para `/painel/login` — com ~90 arquivos de rotas de marketing removidos, não sobrava nada coerente para `/` renderizar; uma landing page nova, meio-construída, não é o objetivo desta fase (ver `docs/legispro/product/TENANT_LEGAL_WEBSITE_ADDON.md` para onde essa funcionalidade pode voltar como produto).
2. **Toda identidade pessoal da Karine usada como *default global* foi removida do código-fonte**, sem exceção por conveniência: `src/config/lawyer.ts`, `src/lib/documentos/office.ts`, `src/lib/email/mailer.ts` e os templates de e-mail que os consomem passaram a ler de variáveis de ambiente (configuráveis pelo operador da plataforma), vazios por padrão — nunca outro valor pessoal fixo no lugar.
3. **A credencial real (`GOOGLE_BUSINESS_PROFILE_API_KEY`) foi removida por completo**, não substituída. Rotação no Google Cloud Console é ação externa do dono da credencial, fora deste repositório.
4. **Nada que seja infraestrutura multi-tenant genuína foi removido** — o motor de blog (`src/lib/blog.ts`, `BlogSidebar.tsx`), o motor de agendamento/lead-capture já tenant-aware, o sistema de placeholders `{{}}` de documento, e o endpoint de contato genérico (`api/contact` + `ContactForm.tsx`) foram preservados como capacidade reutilizável para um futuro add-on de site institucional *por tenant* (ver ADR referenciado acima).
5. **Nenhuma migração de banco, nenhuma alteração de schema, nenhum dado existente apagado.** `Tenant.branding`/`Tenant.contact` (campos já existentes, não usados) permanecem exatamente como estavam — a migração de identidade para essa estrutura é uma decisão de produto futura (Fase 1F/1.2), não parte deste "decouple".
6. **`website-juridico-karine` (repositório separado) e a produção real da Karine nunca foram tocados** — esta decisão é inteiramente sobre limpar o clone/produto LegisPro, não sobre a Karine como cliente real.

## Consequências

- O domínio do LegisPro deixa de expor, para qualquer visitante não autenticado, qualquer dado pessoal da Karine (nome, telefone, WhatsApp, e-mail, endereço, OAB) — mesmo que o navegador chegue direto numa URL antiga.
- Novas instalações/tenants do LegisPro não herdam mais, por padrão, nenhuma identidade pessoal compilada — nem nos e-mails transacionais, nem nos documentos jurídicos gerados, nem na resposta de `/api/lawyers`.
- Recursos que dependiam de configuração ausente (ex.: `LAWYER_WHATSAPP`, `OFFICE_OAB`) agora degradam de forma visível (campo ausente, placeholder `{{}}` não substituído, ou funcionalidade desativada) em vez de silenciosamente mostrar o dado de outra pessoa — comportamento explicitamente exigido por esta fase.
- O site institucional real da Karine (se e quando precisar existir como produto do LegisPro) tem um caminho de reconstrução documentado e deliberado em `docs/legispro/product/TENANT_LEGAL_WEBSITE_ADDON.md`, em vez de reaproveitar às cegas o código antigo que motivou este ADR.
- Detalhamento completo (inventário, classificação A–E, relatório de remoção, revisão de banco) em `docs/legispro/decoupling/`.
