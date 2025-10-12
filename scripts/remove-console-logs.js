#!/usr/bin/env node

/**
 * Script para remover console.logs do código
 * Mantém apenas console.error e console.warn
 */

const fs = require("fs");
const path = require("path");
const glob = require("glob");

console.log("🧹 Removendo console.logs desnecessários...\n");

const srcDir = path.join(process.cwd(), "src");
const files = glob.sync("**/*.{ts,tsx,js,jsx}", {
  cwd: srcDir,
  absolute: true,
  ignore: ["**/node_modules/**", "**/*.test.*", "**/*.spec.*"],
});

let totalRemoved = 0;
let filesModified = 0;

files.forEach((file) => {
  const content = fs.readFileSync(file, "utf8");
  let modified = content;
  let removedInFile = 0;

  // Remover console.log
  const logRegex = /console\.log\s*\([^)]*\)\s*;?/g;
  const matches = content.match(logRegex);
  if (matches) {
    removedInFile += matches.length;
    modified = modified.replace(logRegex, "");
  }

  // Remover console.info
  const infoRegex = /console\.info\s*\([^)]*\)\s*;?/g;
  const infoMatches = content.match(infoRegex);
  if (infoMatches) {
    removedInFile += infoMatches.length;
    modified = modified.replace(infoRegex, "");
  }

  // Remover console.debug
  const debugRegex = /console\.debug\s*\([^)]*\)\s*;?/g;
  const debugMatches = content.match(debugRegex);
  if (debugMatches) {
    removedInFile += debugMatches.length;
    modified = modified.replace(debugRegex, "");
  }

  // Remover linhas vazias duplicadas
  modified = modified.replace(/\n\n\n+/g, "\n\n");

  if (removedInFile > 0) {
    fs.writeFileSync(file, modified, "utf8");
    filesModified++;
    totalRemoved += removedInFile;

    const relativePath = path.relative(process.cwd(), file);
    console.log(
      `✅ ${relativePath} - ${removedInFile} console.log(s) removido(s)`,
    );
  }
});

console.log(`\n📊 Resumo:`);
console.log(`   Arquivos verificados: ${files.length}`);
console.log(`   Arquivos modificados: ${filesModified}`);
console.log(`   Console.logs removidos: ${totalRemoved}`);

if (totalRemoved > 0) {
  console.log(`\n✨ ${totalRemoved} console.logs removidos com sucesso!`);
  console.log(
    "⚠️  console.error e console.warn foram mantidos para debugging\n",
  );
} else {
  console.log("\n✅ Nenhum console.log encontrado. Código limpo!\n");
}
