# Integração Banco de Dados - Personalização

## Estrutura de Dados (Prisma Schema)

### Model BrandingSettings

```prisma
model BrandingSettings {
  id            Int      @id @default(autoincrement())
  tenantId      Int      @unique
  tenant        Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  logoUrl       String?
  primaryColor  String   @default("#1e40af")
  secondaryColor String  @default("#7c3aed")
  officeName    String
  officeAddress String?
  officePhone   String?
  officeEmail   String?
  officeCnpj    String?
  oabNumber     String?
  theme         String   @default("light") // light, dark, auto
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  @@index([tenantId])
  @@map("branding_settings")
}
```

---

## Queries Prisma Necessárias

### 1. Obter Configurações (ou Criar Padrão)

```typescript
async getBrandingSettings(tenantId: number): Promise<BrandingSettings> {
  let settings = await prisma.brandingSettings.findUnique({
    where: { tenantId },
  });

  // Se não existir, criar com valores padrão
  if (!settings) {
    settings = await prisma.brandingSettings.create({
      data: {
        tenantId,
        primaryColor: '#1e40af',
        secondaryColor: '#7c3aed',
        officeName: 'Escritório Jurídico',
        theme: 'light',
      },
    });
  }

  return settings;
}
```

### 2. Atualizar Configurações

```typescript
async updateBrandingSettings(
  tenantId: number,
  data: UpdateBrandingDto,
  logoFile?: Express.Multer.File
): Promise<BrandingSettings> {
  // Upload de logo se fornecido
  let logoUrl = undefined;
  if (logoFile) {
    logoUrl = await uploadLogo(tenantId, logoFile);
    
    // Deletar logo anterior se existir
    const current = await prisma.brandingSettings.findUnique({
      where: { tenantId },
      select: { logoUrl: true },
    });
    
    if (current?.logoUrl) {
      await deleteLogoFromStorage(current.logoUrl);
    }
  }

  const updateData: any = { ...data };
  if (logoUrl) {
    updateData.logoUrl = logoUrl;
  }

  const settings = await prisma.brandingSettings.upsert({
    where: { tenantId },
    update: updateData,
    create: {
      tenantId,
      ...updateData,
      logoUrl,
    },
  });

  return settings;
}
```

### 3. Remover Logo

```typescript
async removeLogo(tenantId: number): Promise<void> {
  const settings = await prisma.brandingSettings.findUnique({
    where: { tenantId },
    select: { logoUrl: true },
  });

  if (settings?.logoUrl) {
    await deleteLogoFromStorage(settings.logoUrl);
  }

  await prisma.brandingSettings.update({
    where: { tenantId },
    data: { logoUrl: null },
  });
}
```

---

## Upload de Logo

### Função de Upload

```typescript
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';

const s3Client = new S3Client({
  region: process.env.AWS_REGION,
});

async function uploadLogo(tenantId: number, file: Express.Multer.File): Promise<string> {
  // Validar formato
  const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml'];
  if (!validTypes.includes(file.mimetype)) {
    throw new BadRequestException('Formato de arquivo inválido. Use PNG, JPG ou SVG.');
  }

  // Validar tamanho (2MB)
  if (file.size > 2 * 1024 * 1024) {
    throw new BadRequestException('Arquivo muito grande. Máximo 2MB.');
  }

  // Gerar nome único
  const extension = file.originalname.split('.').pop();
  const fileName = `logos/tenant-${tenantId}-${uuidv4()}.${extension}`;

  // Upload para S3
  const command = new PutObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET,
    Key: fileName,
    Body: file.buffer,
    ContentType: file.mimetype,
    ACL: 'public-read',
  });

  await s3Client.send(command);

  // Retornar URL pública
  return `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${fileName}`;
}

async function deleteLogoFromStorage(logoUrl: string): Promise<void> {
  try {
    // Extrair key da URL
    const url = new URL(logoUrl);
    const key = url.pathname.substring(1); // Remove leading /

    const command = new DeleteObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET,
      Key: key,
    });

    await s3Client.send(command);
  } catch (error) {
    console.error('Erro ao deletar logo do storage:', error);
    // Não falhar se não conseguir deletar
  }
}
```

### Alternativa: Sistema de Arquivos (Desenvolvimento)

```typescript
import * as fs from 'fs/promises';
import * as path from 'path';

async function uploadLogoLocal(tenantId: number, file: Express.Multer.File): Promise<string> {
  const uploadDir = path.join(process.cwd(), 'uploads', 'logos');
  await fs.mkdir(uploadDir, { recursive: true });

  const fileName = `tenant-${tenantId}-${Date.now()}.${file.originalname.split('.').pop()}`;
  const filePath = path.join(uploadDir, fileName);

  await fs.writeFile(filePath, file.buffer);

  // Retornar URL relativa ou absoluta
  return `/uploads/logos/${fileName}`;
}
```

---

## Validações

### Validação de Cores

```typescript
function validateColor(color: string): boolean {
  return /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(color);
}
```

### Validação de Tema

```typescript
function validateTheme(theme: string): boolean {
  return ['light', 'dark', 'auto'].includes(theme);
}
```

---

## Cache

### Cache de Configurações

```typescript
async getBrandingSettingsCached(tenantId: number): Promise<BrandingSettings> {
  const cacheKey = `branding:${tenantId}`;
  const cached = await redis.get(cacheKey);

  if (cached) {
    return JSON.parse(cached);
  }

  const settings = await getBrandingSettings(tenantId);
  await redis.setex(cacheKey, 3600, JSON.stringify(settings)); // Cache por 1 hora

  return settings;
}
```

**Invalidar cache quando:**
- Configurações atualizadas
- Logo alterado/removido

---

## Índices

```prisma
@@index([tenantId]) // Já é unique, mas index ajuda em joins
```

---

## Notas de Implementação

1. **Criação Automática**: Sempre criar configurações padrão se não existirem
2. **Upload**: Usar multer ou @nestjs/platform-express para upload
3. **Storage**: Configurar variáveis de ambiente para S3 ou storage escolhido
4. **CDN**: Configurar CDN para servir logos (CloudFront, Cloudflare, etc.)
5. **Validação de Arquivo**: Validar antes de processar upload
