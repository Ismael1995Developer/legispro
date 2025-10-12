#!/usr/bin/env node

/**
 * Script para alternar entre configurações de build Vercel e Hostinger
 */

const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
const target = args[0]; // 'vercel' ou 'hostinger'

const configFiles = {
  vercel: "next.config.vercel.ts",
  hostinger: "next.config.ts",
};

const mainConfigFile = "next.config.ts";

if (!target || !configFiles[target]) {
  console.error(
    "❌ Uso: node scripts/select-build-config.js [vercel|hostinger]",
  );
  process.exit(1);
}

const sourceFile = path.join(process.cwd(), configFiles[target]);
const targetFile = path.join(process.cwd(), mainConfigFile);

try {
  // Faz backup do arquivo atual
  if (fs.existsSync(targetFile)) {
    const backupFile = `${targetFile}.backup`;
    fs.copyFileSync(targetFile, backupFile);
    console.log(`📦 Backup criado: ${backupFile}`);
  }

  // Copia o arquivo de configuração apropriado
  if (target === "vercel") {
    fs.copyFileSync(sourceFile, targetFile);
    console.log("✅ Configuração Vercel ativada!");
    console.log("   - SSG/ISR habilitado");
    console.log("   - Otimização de imagens ativa");
    console.log("   - Headers de cache configurados");
    console.log("\n🚀 Pronto para deploy na Vercel!");
    console.log("   Execute: npm run build:vercel");
  } else {
    // Para Hostinger, mantém o arquivo original
    console.log("✅ Configuração Hostinger ativada!");
    console.log("   - Export estático habilitado");
    console.log("   - Output: build/");
    console.log("\n🚀 Pronto para deploy no Hostinger!");
    console.log("   Execute: npm run build:hostinger");
  }
} catch (error) {
  console.error("❌ Erro ao alternar configuração:", error.message);
  process.exit(1);
}
