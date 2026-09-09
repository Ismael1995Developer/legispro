# LICENSING — postura de licenciamento do LegisPro

> Fase 1.2R. Decisão de produto aprovada: LegisPro é software proprietário comercial da LeadForge Digital.

## Código próprio

Todo o código-fonte deste repositório (`legispro`) é propriedade exclusiva da LeadForge Digital, sob licença proprietária — ver `LICENSE` na raiz do repositório. Resumo:

- Não é open source.
- Não pode ser copiado, modificado, redistribuído, sublicenciado ou comercializado por terceiros sem acordo comercial escrito com a LeadForge Digital.
- `package.json#license` está marcado `"UNLICENSED"` (convenção do npm para pacote privado/proprietário — também reforçado por `"private": true`).

## Dependências de terceiros (open source)

O produto usa bibliotecas open source normalmente — usar uma dependência MIT/Apache/BSD dentro de um produto proprietário é uso comercial padrão e não obriga a abrir o código do LegisPro. Auditoria completa em `docs/legispro/THIRD_PARTY_LICENSES.md` e resumo em `THIRD_PARTY_NOTICES.md` (raiz).

**Nunca remover ou alterar avisos de copyright de bibliotecas de terceiros** — eles continuam valendo, mesmo com o código próprio sendo proprietário. A licença proprietária do LegisPro cobre APENAS o código escrito pela LeadForge Digital, nunca as dependências.

## Antes de adicionar uma dependência nova

1. Confirmar a licença vigente na página oficial/`LICENSE` do pacote no momento da instalação (licença pode mudar entre versões).
2. Rejeitar por padrão: GPL-only, AGPL, SSPL, BSL, ou qualquer licença "source-available" com cláusula que restrinja uso comercial de SaaS — nenhuma dependência hoje tem esse problema (ver auditoria), mas a regra vale para futuras adições.
3. Consultar `docs/legispro/OPEN_SOURCE_CATALOG.md` primeiro — é bem provável que a categoria já tenha sido pesquisada e classificada.

## O que esta LICENSE não é

Não substitui, e não deve ser confundida com, os documentos comerciais que a venda do LegisPro como SaaS vai precisar no futuro:

- Terms of Service (termos de uso do produto para o cliente final/tenant).
- Privacy Policy (tratamento de dados pessoais — LGPD, dado o domínio jurídico).
- DPA (Data Processing Agreement) — especialmente relevante por processar dados de clientes de escritórios de advocacia.
- SLA (nível de serviço).
- Commercial/Subscription Agreement — os termos comerciais reais da assinatura.

Nenhum desses documentos foi criado nesta fase — só a base de licenciamento do CÓDIGO foi preparada. A venda do SaaS ocorre via assinatura + termos comerciais próprios, a definir em fase de produto/jurídico específica.
