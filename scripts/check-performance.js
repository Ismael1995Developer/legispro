#!/usr/bin/env node

/**
 * Script para verificar performance e bundle size
 */

const fs = require("fs");
const path = require("path");

console.log("🔍 Verificando Performance do Bundle...\n");

const buildDir = path.join(process.cwd(), ".next");
const buildManifest = path.join(buildDir, "build-manifest.json");

if (!fs.existsSync(buildManifest)) {
  console.log("❌ Build não encontrado. Execute: npm run build");
  process.exit(1);
}

// Ler build manifest
const manifest = JSON.parse(fs.readFileSync(buildManifest, "utf8"));

console.log("📊 Bundle Analysis:\n");

// Calcular tamanho total
let totalSize = 0;
const pageSizes = {};

// Analisar páginas
for (const [page, files] of Object.entries(manifest.pages)) {
  let pageSize = 0;

  files.forEach((file) => {
    const filePath = path.join(buildDir, file);
    if (fs.existsSync(filePath)) {
      const stats = fs.statSync(filePath);
      pageSize += stats.size;
      totalSize += stats.size;
    }
  });

  pageSizes[page] = pageSize;
}

// Ordenar por tamanho
const sortedPages = Object.entries(pageSizes)
  .sort(([, a], [, b]) => b - a)
  .slice(0, 10);

console.log("📦 Top 10 Maiores Páginas:\n");
sortedPages.forEach(([page, size]) => {
  const sizeKB = (size / 1024).toFixed(2);
  const status = size > 500000 ? "⚠️" : "✅";
  console.log(`${status} ${page.padEnd(30)} ${sizeKB.padStart(10)} KB`);
});

console.log(
  `\n📊 Total Bundle Size: ${(totalSize / 1024 / 1024).toFixed(2)} MB\n`,
);

// Recomendações
console.log("💡 Recomendações:\n");

const largePages = sortedPages.filter(([, size]) => size > 500000);
if (largePages.length > 0) {
  console.log("⚠️  Páginas grandes detectadas (> 500KB):");
  largePages.forEach(([page]) => {
    console.log(`   - ${page}`);
  });
  console.log("\n   Considere:");
  console.log("   • Dynamic imports para componentes pesados");
  console.log("   • Code splitting mais agressivo");
  console.log("   • Lazy loading de bibliotecas grandes\n");
} else {
  console.log("✅ Todos os bundles estão otimizados!\n");
}

// Verificar arquivos duplicados
console.log("🔎 Verificando otimizações...\n");

const staticDir = path.join(buildDir, "static");
if (fs.existsSync(staticDir)) {
  const chunks = path.join(staticDir, "chunks");
  if (fs.existsSync(chunks)) {
    const chunkFiles = fs.readdirSync(chunks);
    console.log(`✅ Total de chunks gerados: ${chunkFiles.length}`);

    const largeChunks = chunkFiles.filter((file) => {
      const stats = fs.statSync(path.join(chunks, file));
      return stats.size > 100000; // > 100KB
    });

    if (largeChunks.length > 0) {
      console.log(`⚠️  Chunks grandes (> 100KB): ${largeChunks.length}`);
      console.log("   Considere split adicional\n");
    } else {
      console.log("✅ Todos os chunks estão otimizados\n");
    }
  }
}

// Performance targets
console.log("🎯 Performance Targets:\n");
console.log("✅ First Load JS: < 100KB (optimal)");
console.log("⚠️  First Load JS: 100-200KB (good)");
console.log("❌ First Load JS: > 200KB (needs optimization)\n");

// Calcular First Load JS médio
const avgFirstLoad = totalSize / Object.keys(pageSizes).length;
const avgKB = (avgFirstLoad / 1024).toFixed(2);

if (avgFirstLoad < 100000) {
  console.log(`✅ Média First Load JS: ${avgKB} KB (Excelente!)`);
} else if (avgFirstLoad < 200000) {
  console.log(`⚠️  Média First Load JS: ${avgKB} KB (Bom, mas pode melhorar)`);
} else {
  console.log(`❌ Média First Load JS: ${avgKB} KB (Precisa otimizar!)`);
}

console.log("\n🎉 Análise completa!\n");
