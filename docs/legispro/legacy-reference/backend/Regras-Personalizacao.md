# Regras de Negócio - Personalização

## Visão Geral

Este documento descreve todas as regras de negócio, validações e casos especiais para o módulo de personalização (branding).

---

## Regras de Acesso

### Quem Pode Gerenciar Branding

1. **GLOBAL_ADMIN**
   - Pode gerenciar branding de todos os tenants
   - Não precisa de permissões específicas

2. **TENANT_ADMIN**
   - Pode gerenciar branding apenas do seu tenant
   - Não precisa de permissões específicas

3. **ADMIN (role admin)**
   - Pode gerenciar branding se tiver permissão `settings:*`
   - Filtro automático por `tenantId`

4. **Outros Roles**
   - Podem visualizar branding (qualquer usuário autenticado)
   - Precisam de permissão `settings:update` para modificar

---

## Validações de Negócio

### 1. Nome do Escritório Obrigatório

**Regra**: `officeName` é obrigatório e não pode estar vazio.

**Validação:**
```typescript
if (!data.officeName || data.officeName.trim().length === 0) {
  throw new BadRequestException('Nome do escritório é obrigatório');
}
```

---

### 2. Validação de Cores

**Regra**: Cores devem estar no formato hexadecimal válido.

**Validação:**
```typescript
function validateColor(color: string): boolean {
  return /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(color);
}

if (!validateColor(data.primaryColor)) {
  throw new BadRequestException('Cor primária inválida. Use formato hex (#RRGGBB ou #RGB)');
}

if (!validateColor(data.secondaryColor)) {
  throw new BadRequestException('Cor secundária inválida. Use formato hex (#RRGGBB ou #RGB)');
}
```

---

### 3. Validação de Tema

**Regra**: Tema deve ser uma das opções válidas.

**Validação:**
```typescript
const VALID_THEMES = ['light', 'dark', 'auto'];

if (!VALID_THEMES.includes(data.theme)) {
  throw new BadRequestException('Tema inválido. Use: light, dark ou auto');
}
```

---

### 4. Validação de Logo

**Regra**: Logo deve atender aos seguintes critérios:

**Validações:**
- Formato: PNG, JPG, JPEG ou SVG
- Tamanho máximo: 2MB
- Dimensões recomendadas: mínimo 200x200px, máximo 2000x2000px

**Validação:**
```typescript
function validateLogo(file: Express.Multer.File): void {
  const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml'];
  if (!validTypes.includes(file.mimetype)) {
    throw new BadRequestException('Formato de logo inválido. Use PNG, JPG ou SVG.');
  }

  if (file.size > 2 * 1024 * 1024) {
    throw new BadRequestException('Logo muito grande. Máximo 2MB.');
  }

  // Validação de dimensões (opcional, requer biblioteca como sharp)
  // if (width < 200 || height < 200) {
  //   throw new BadRequestException('Logo muito pequeno. Mínimo 200x200px.');
  // }
}
```

---

### 5. Validação de E-mail

**Regra**: Se fornecido, e-mail deve ser válido.

**Validação:**
```typescript
if (data.officeEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.officeEmail)) {
  throw new BadRequestException('E-mail do escritório inválido');
}
```

---

### 6. Validação de CNPJ

**Regra**: Se fornecido, CNPJ deve ser válido (opcional).

**Validação:**
```typescript
function validateCNPJ(cnpj: string): boolean {
  // Remover caracteres não numéricos
  const cleaned = cnpj.replace(/[^\d]/g, '');
  
  if (cleaned.length !== 14) return false;
  
  // Validar dígitos verificadores (algoritmo CNPJ)
  // ... implementação do algoritmo
  return true;
}

if (data.officeCnpj && !validateCNPJ(data.officeCnpj)) {
  throw new BadRequestException('CNPJ inválido');
}
```

---

## Criação Automática

### Configurações Padrão

**Regra**: Se não houver configurações ao buscar, criar automaticamente com valores padrão.

**Valores Padrão:**
```typescript
const DEFAULT_SETTINGS = {
  primaryColor: '#1e40af', // Azul
  secondaryColor: '#7c3aed', // Roxo
  officeName: 'Escritório Jurídico',
  theme: 'light',
};
```

**Implementação:**
```typescript
async getBrandingSettings(tenantId: number): Promise<BrandingSettings> {
  let settings = await prisma.brandingSettings.findUnique({
    where: { tenantId },
  });

  if (!settings) {
    settings = await prisma.brandingSettings.create({
      data: {
        tenantId,
        ...DEFAULT_SETTINGS,
      },
    });
  }

  return settings;
}
```

---

## Upload de Logo

### Processo de Upload

1. **Receber arquivo** via multipart/form-data
2. **Validar** formato e tamanho
3. **Gerar nome único** (ex: `tenant-{tenantId}-{timestamp}.png`)
4. **Upload para storage** (S3, Cloudinary, etc.)
5. **Salvar URL** no banco
6. **Deletar logo anterior** (se existir)

### Storage

**Desenvolvimento:**
- Sistema de arquivos local
- Pasta: `uploads/logos/`

**Produção:**
- AWS S3 (recomendado)
- Cloudinary
- Outro serviço de storage

---

## Aplicação de Tema

### CSS Variables

**Regra**: Cores são aplicadas via CSS Variables no frontend.

**Estrutura:**
```css
:root {
  --color-primary: #1e40af;
  --color-secondary: #7c3aed;
}
```

### Tema Dark/Light

**Regra**: Tema é aplicado via classe `dark` no elemento `<html>`.

**Implementação:**
- `light`: Sem classe `dark`
- `dark`: Com classe `dark`
- `auto`: Detecta preferência do sistema via `prefers-color-scheme`

---

## Cache

### Cache de Configurações

**Regra**: Configurações devem ser cacheadas para melhor performance.

**Estratégia:**
- Cache por 1 hora (Redis)
- Invalidar quando:
  - Configurações atualizadas
  - Logo alterado/removido

**Chave de Cache:**
```
branding:{tenantId}
```

---

## Segurança

### Sanitização de Upload

**Regra**: Validar e sanitizar arquivos de logo para prevenir vulnerabilidades.

**Validações:**
- Tipo MIME correto
- Extensão de arquivo corresponde ao tipo MIME
- Tamanho dentro do limite
- Sem conteúdo malicioso (opcional: scan de vírus)

---

## Performance

### Otimização de Logo

**Regra**: Logos devem ser otimizados antes do upload.

**Recomendações:**
- Redimensionar para tamanho máximo (ex: 500x500px)
- Comprimir (PNG/JPG)
- Gerar múltiplos tamanhos (thumbnail, medium, large)
- Usar WebP quando possível

**Implementação (com sharp):**
```typescript
import sharp from 'sharp';

async function optimizeLogo(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer)
    .resize(500, 500, { fit: 'inside', withoutEnlargement: true })
    .png({ quality: 90 })
    .toBuffer();
}
```

---

## Auditoria

### Operações Auditadas

1. Atualização de configurações
2. Upload de logo
3. Remoção de logo
4. Alteração de tema

### Dados de Auditoria

- `userId`: ID do usuário
- `action`: Tipo de ação
- `changes`: Campos alterados
- `timestamp`: Data e hora

---

## Casos Especiais

### Logo Não Disponível

**Regra**: Se logo não estiver disponível, usar logo padrão do sistema.

**Implementação:**
```typescript
function getLogoUrl(settings: BrandingSettings): string {
  return settings.logoUrl || '/logo-default.png';
}
```

---

### Tema Automático

**Regra**: Quando tema é `auto`, frontend detecta preferência do sistema.

**Implementação (Frontend):**
```typescript
if (theme === 'auto') {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.classList.toggle('dark', prefersDark);
}
```

---

## Migração de Dados

### Migração de Configurações Legadas

Se houver configurações em formato antigo:

```typescript
async migrateLegacyBranding() {
  const tenants = await prisma.tenant.findMany();

  for (const tenant of tenants) {
    const legacy = await prisma.legacyBranding.findUnique({
      where: { tenantId: tenant.id },
    });

    if (legacy) {
      await prisma.brandingSettings.create({
        data: {
          tenantId: tenant.id,
          logoUrl: legacy.logo,
          primaryColor: legacy.primaryColor || '#1e40af',
          secondaryColor: legacy.secondaryColor || '#7c3aed',
          officeName: legacy.name || 'Escritório Jurídico',
          theme: 'light',
        },
      });
    }
  }
}
```
