const fs = require("fs");
const path = require("path");

/**
 * Script para gerar instruções sobre como criar as imagens sociais
 * As imagens devem ser criadas com as especificações abaixo
 */

const socialImagesSpecs = {
  "social-share-1200x630.webp": {
    dimensions: "1200x630px",
    description: "Imagem principal para compartilhamento social",
    content: [
      "Logo da Dra. Karine Paulino (centro)",
      'Nome: "Dra. Karine Paulino"',
      'Especialização: "Advogada"',
      'Localização: "Caxias do Sul - RS"',
      'Contato: "Consultoria Jurídica"',
      "Fundo: Gradiente azul profissional",
      "Cores: Azul (#1e40af) e branco",
    ],
  },
  "social-trabalhista-1200x630.webp": {
    dimensions: "1200x630px",
    description: "Imagem específica para Direito Trabalhista",
    content: [
      "Logo da Dra. Karine Paulino",
      'Título: "Direito Trabalhista"',
      'Subtítulo: "Dra. Karine Paulino"',
      'Especialização: "Advogada Trabalhista"',
      'Localização: "Caxias do Sul - RS"',
      "Ícone: Balança da justiça ou martelo",
      "Fundo: Gradiente azul com elementos jurídicos",
    ],
  },
  "social-familia-1200x630.webp": {
    dimensions: "1200x630px",
    description: "Imagem específica para Direito de Família",
    content: [
      "Logo da Dra. Karine Paulino",
      'Título: "Direito de Família"',
      'Subtítulo: "Dra. Karine Paulino"',
      'Especialização: "Advogada de Família"',
      'Localização: "Caxias do Sul - RS"',
      "Ícone: Coração ou família",
      "Fundo: Gradiente azul com elementos familiares",
    ],
  },
  "social-criminal-1200x630.webp": {
    dimensions: "1200x630px",
    description: "Imagem específica para Direito Criminal",
    content: [
      "Logo da Dra. Karine Paulino",
      'Título: "Direito Criminal"',
      'Subtítulo: "Dra. Karine Paulino"',
      'Especialização: "Advogada Criminalista"',
      'Localização: "Caxias do Sul - RS"',
      "Ícone: Escudo ou balança",
      "Fundo: Gradiente azul com elementos jurídicos",
    ],
  },
};

console.log("🎨 Especificações para Imagens Sociais\n");

Object.entries(socialImagesSpecs).forEach(([filename, spec]) => {
  console.log(`📄 ${filename}`);
  console.log(`   Dimensões: ${spec.dimensions}`);
  console.log(`   Descrição: ${spec.description}`);
  console.log("   Conteúdo:");
  spec.content.forEach((item) => {
    console.log(`     • ${item}`);
  });
  console.log("");
});

console.log("📝 Instruções:");
console.log("1. Use um editor como Figma, Canva ou Photoshop");
console.log("2. Crie as imagens com as dimensões exatas especificadas");
console.log("3. Use as cores da marca: Azul (#1e40af) e branco");
console.log("4. Salve no formato WebP para melhor performance");
console.log("5. Coloque as imagens na pasta: website/public/images/");
console.log(
  "6. Teste o compartilhamento usando: https://developers.facebook.com/tools/debug/",
);

// Criar arquivo de instruções
const instructionsPath = path.join(
  __dirname,
  "../public/images/INSTRUCOES-IMAGENS-SOCIAIS.md",
);
const instructions = `# Instruções para Criação das Imagens Sociais

## Especificações Técnicas
- **Formato**: WebP
- **Dimensões**: 1200x630px (proporção 1.91:1)
- **Qualidade**: Alta resolução
- **Cores**: Azul (#1e40af) e branco

## Ferramentas Recomendadas
- Figma (gratuito)
- Canva (gratuito)
- Adobe Photoshop
- GIMP (gratuito)

## Teste de Compartilhamento
1. Facebook: https://developers.facebook.com/tools/debug/
2. Twitter: https://cards-dev.twitter.com/validator
3. LinkedIn: https://www.linkedin.com/post-inspector/
4. WhatsApp: Compartilhe o link e verifique a visualização

## Arquivos Necessários
${Object.keys(socialImagesSpecs)
  .map((file) => `- \`${file}\``)
  .join("\n")}

## Localização
Coloque todos os arquivos na pasta: \`website/public/images/\`
`;

fs.writeFileSync(instructionsPath, instructions);
console.log(`\n✅ Instruções salvas em: ${instructionsPath}`);
