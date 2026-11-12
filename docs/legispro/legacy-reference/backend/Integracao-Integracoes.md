# Integração Banco de Dados - Integrações

## Estrutura de Dados (Prisma Schema)

### Model Integration

```prisma
model Integration {
  id        Int      @id @default(autoincrement())
  type      String   // whatsapp, smtp, google_calendar
  name      String
  status    String   @default("disconnected") // connected, disconnected, error, pending
  config    Json     // Configuração específica por tipo
  tenantId  Int
  tenant    Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([tenantId, type])
  @@index([tenantId])
  @@index([type])
  @@map("integrations")
}
```

---

## Queries Prisma Necessárias

### 1. Listar Integrações

```typescript
async listIntegrations(tenantId: number): Promise<Integration[]> {
  const integrations = await prisma.integration.findMany({
    where: { tenantId },
    orderBy: { type: 'asc' },
  });

  return integrations;
}
```

### 2. Buscar por Tipo

```typescript
async getIntegrationByType(
  tenantId: number,
  type: string
): Promise<Integration | null> {
  const integration = await prisma.integration.findUnique({
    where: {
      tenantId_type: {
        tenantId,
        type,
      },
    },
  });

  return integration;
}
```

### 3. Criar ou Atualizar (Upsert)

```typescript
async upsertIntegration(
  tenantId: number,
  type: string,
  config: any,
  name: string
): Promise<Integration> {
  const integration = await prisma.integration.upsert({
    where: {
      tenantId_type: {
        tenantId,
        type,
      },
    },
    update: {
      config,
      name,
      status: 'pending', // Será atualizado após teste
      updatedAt: new Date(),
    },
    create: {
      tenantId,
      type,
      name,
      config,
      status: 'pending',
    },
  });

  return integration;
}
```

### 4. Atualizar Status

```typescript
async updateIntegrationStatus(
  tenantId: number,
  type: string,
  status: 'connected' | 'disconnected' | 'error' | 'pending'
): Promise<Integration> {
  const integration = await prisma.integration.update({
    where: {
      tenantId_type: {
        tenantId,
        type,
      },
    },
    data: {
      status,
      updatedAt: new Date(),
    },
  });

  return integration;
}
```

---

## Armazenamento de Configurações

### WhatsApp Config (JSON)
```json
{
  "token": "encrypted_token",
  "phoneNumber": "+5511999999999",
  "apiUrl": "https://api.whatsapp.com"
}
```

### SMTP Config (JSON)
```json
{
  "host": "smtp.gmail.com",
  "port": 587,
  "username": "user@example.com",
  "password": "encrypted_password",
  "secure": true,
  "fromEmail": "noreply@example.com",
  "fromName": "Escritório Jurídico"
}
```

### Google Calendar Config (JSON)
```json
{
  "accessToken": "encrypted_access_token",
  "refreshToken": "encrypted_refresh_token",
  "email": "usuario@exemplo.com",
  "calendarId": "primary"
}
```

---

## Segurança

### Criptografia de Dados Sensíveis

**Regra**: Tokens, senhas e tokens OAuth devem ser criptografados antes de salvar.

**Implementação:**
```typescript
import * as crypto from 'crypto';

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY; // 32 bytes
const ALGORITHM = 'aes-256-gcm';

function encrypt(text: string): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY), iv);
  
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  const authTag = cipher.getAuthTag();
  
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

function decrypt(encryptedText: string): string {
  const [ivHex, authTagHex, encrypted] = encryptedText.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  
  const decipher = crypto.createDecipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY), iv);
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
}
```

---

## Índices Recomendados

```prisma
@@unique([tenantId, type]) // Garante uma integração por tipo por tenant
@@index([tenantId])
@@index([type])
@@index([status]) // Para queries de status
```

---

## Validações

### Validação de Tipo

```typescript
const VALID_TYPES = ['whatsapp', 'smtp', 'google_calendar'];

if (!VALID_TYPES.includes(type)) {
  throw new BadRequestException('Tipo de integração inválido');
}
```

### Validação de Configuração

```typescript
function validateConfig(type: string, config: any): void {
  switch (type) {
    case 'whatsapp':
      if (!config.token || !config.phoneNumber) {
        throw new BadRequestException('Token e número são obrigatórios para WhatsApp');
      }
      break;
    case 'smtp':
      if (!config.host || !config.port || !config.username || !config.password || !config.fromEmail) {
        throw new BadRequestException('Configuração SMTP incompleta');
      }
      break;
    case 'google_calendar':
      // Validação após OAuth
      break;
  }
}
```
