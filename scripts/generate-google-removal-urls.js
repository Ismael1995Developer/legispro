#!/usr/bin/env node
/**
 * Script para gerar arquivo de URLs para remoção do índice do Google
 *
 * Este script cria um arquivo com URLs antigas que não existem mais
 * e devem ser removidas do Google Search Console
 *
 * Uso: node scripts/generate-google-removal-urls.js
 */

const fs = require("fs");
const path = require("path");

// URLs antigas que retornam 404 e devem ser removidas do Google
const outdatedUrls = [
  "/adultizacao-digital",
  "/acordos-extrajudiciais",
  "/entenda-seus-direitos",
  "/servicosgeral/direito-civil",
  "/ganhar-dinheiro-com-blog-juridico",
  "/blog/direitos-fundamentais-cidadao.html",
  "/advogado-familiarista-caxias-do-sul",
  "/blog/defesa-criminal-processo.html",
  "/como-surgiu-a-lei-maria-da-penha",
];

const siteUrl = "https://karinepaulinoadvocacia.com.br";

// Gerar arquivo de URLs completas
const fullUrls = outdatedUrls.map((url) => `${siteUrl}${url}`);

// Criar conteúdo do arquivo
const content = {
  generatedAt: new Date().toISOString(),
  siteUrl: siteUrl,
  totalUrls: outdatedUrls.length,
  reason: "URLs antigas que não existem mais e retornam 404",
  action: "Remover do índice do Google Search Console",
  urls: fullUrls,
  relativeUrls: outdatedUrls,
  instructions: {
    step1:
      "Acesse o Google Search Console: https://search.google.com/search-console",
    step2: 'Vá em "Remoções" no menu lateral',
    step3: 'Clique em "Nova solicitação"',
    step4: 'Selecione "Remover temporariamente URL"',
    step5: "Cole cada URL da lista abaixo e solicite a remoção",
    step6: "Aguarde a aprovação (geralmente 24-48 horas)",
    note: "Após 6 meses, o Google automaticamente removerá as URLs que retornam 404",
  },
};

// Criar arquivo JSON
const jsonPath = path.join(
  __dirname,
  "..",
  "public",
  "urls-to-remove-from-google.json",
);
fs.writeFileSync(jsonPath, JSON.stringify(content, null, 2), "utf8");

// Criar arquivo TXT simples (uma URL por linha)
const txtContent = [
  "# URLs para remover do Google Search Console",
  `# Gerado em: ${new Date().toLocaleString("pt-BR")}`,
  `# Total: ${fullUrls.length} URLs`,
  "#",
  "# INSTRUÇÕES:",
  "# 1. Acesse: https://search.google.com/search-console",
  "# 2. Selecione a propriedade: karinepaulinoadvocacia.com.br",
  '# 3. Vá em "Remoções" no menu lateral',
  '# 4. Clique em "Nova solicitação"',
  "# 5. Para cada URL abaixo, solicite a remoção",
  "#",
  "# URLs para remover:",
  "",
  ...fullUrls,
].join("\n");

const txtPath = path.join(
  __dirname,
  "..",
  "public",
  "urls-to-remove-from-google.txt",
);
fs.writeFileSync(txtPath, txtContent, "utf8");

// Criar documento de instruções em Markdown
const mdContent = `# Remoção de URLs do Google Search Console

**Data de geração:** ${new Date().toLocaleString("pt-BR")}  
**Total de URLs:** ${fullUrls.length}  
**Site:** ${siteUrl}

## 📋 Motivo

Estas URLs são páginas antigas que não existem mais no site e retornam erro 404. Elas foram indexadas pelo Google anteriormente, mas precisam ser removidas do índice para melhorar o SEO.

## 🔧 Como Remover as URLs do Google

### Método 1: Remoção Temporária (Rápida - 24-48h)

1. Acesse o [Google Search Console](https://search.google.com/search-console)
2. Selecione a propriedade: **karinepaulinoadvocacia.com.br**
3. No menu lateral, clique em **"Remoções"**
4. Clique no botão **"Nova solicitação"**
5. Selecione **"Remover temporariamente URL"**
6. Cole cada URL da lista abaixo
7. Clique em **"Avançar"** e depois **"Enviar solicitação"**
8. Repita para todas as URLs

⚠️ **Nota:** A remoção temporária dura 6 meses. Após esse período, se a URL ainda retornar 404, será removida permanentemente.

### Método 2: Remoção Permanente (Automática)

O Google remove automaticamente URLs que retornam 404 após alguns meses. Como todas essas URLs já retornam 404, eventualmente serão removidas. O Método 1 acelera esse processo.

## 📝 URLs para Remover

${fullUrls.map((url, index) => `${index + 1}. ${url}`).join("\n")}

## 📊 URLs por Categoria

### URLs de Páginas Antigas
${outdatedUrls
  .filter((url) => !url.startsWith("/blog/"))
  .map((url) => `- ${siteUrl}${url}`)
  .join("\n")}

### URLs de Blog com Extensão Incorreta (.html)
${outdatedUrls
  .filter((url) => url.endsWith(".html"))
  .map((url) => {
    const correctUrl = url.replace(".html", "");
    return `- ❌ ${siteUrl}${url}\n  ✅ Correta: ${siteUrl}${correctUrl}`;
  })
  .join("\n")}

## ✅ Verificação

Após solicitar a remoção, você pode verificar o status em:
- Google Search Console > Remoções > Aba "Solicitações"

O processamento geralmente leva de 24 a 48 horas.

## 🔍 Prevenção Futura

Para evitar que novas URLs 404 sejam indexadas:

1. ✅ O arquivo \`robots.txt\` foi atualizado para bloquear essas URLs
2. ✅ O arquivo \`404.html\` tem meta tag \`noindex\`
3. ✅ O \`next-sitemap.config.js\` não inclui essas URLs

## 📞 Suporte

Se precisar de ajuda, consulte a documentação oficial:
- [Remover conteúdo do Google](https://developers.google.com/search/docs/advanced/crawling/remove-information)
- [Central de Ajuda do Search Console](https://support.google.com/webmasters/answer/9689846)
`;

const mdPath = path.join(__dirname, "..", "docs", "REMOVER_URLS_GOOGLE.md");
fs.writeFileSync(mdPath, mdContent, "utf8");

// Log de sucesso
console.log("✅ Arquivos gerados com sucesso!");
console.log("");
console.log("📁 Arquivos criados:");
console.log(`   1. ${jsonPath}`);
console.log(`   2. ${txtPath}`);
console.log(`   3. ${mdPath}`);
console.log("");
console.log("📋 Total de URLs para remover:", fullUrls.length);
console.log("");
console.log("🔗 URLs para remover:");
fullUrls.forEach((url, index) => {
  console.log(`   ${index + 1}. ${url}`);
});
console.log("");
console.log("📖 Leia as instruções completas em:");
console.log(`   docs/REMOVER_URLS_GOOGLE.md`);
console.log("");
console.log("🚀 Próximos passos:");
console.log("   1. Execute: npm run build (para gerar novo sitemap)");
console.log("   2. Faça deploy das alterações");
console.log("   3. Acesse o Google Search Console");
console.log("   4. Solicite a remoção das URLs listadas acima");
