# Integração Banco de Dados - Automações

## Estrutura de Dados (Prisma Schema)

### Model Automation

```prisma
model Automation {
  id        Int      @id @default(autoincrement())
  name      String
  type      String   // reminder, message, deadline, task
  trigger   Json     // AutomationTrigger
  action    Json     // AutomationAction
  isActive  Boolean  @default(true)
  tenantId  Int
  tenant    Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([tenantId])
  @@index([type])
  @@index([isActive])
  @@index([tenantId, isActive]) // Para queries de automações ativas
  @@map("automations")
}
```

---

## Queries Prisma Necessárias

### 1. Listar Automações

```typescript
async listAutomations(
  tenantId: number,
  filters?: { type?: string; isActive?: boolean }
): Promise<Automation[]> {
  const where: any = { tenantId };

  if (filters?.type) {
    where.type = filters.type;
  }

  if (filters?.isActive !== undefined) {
    where.isActive = filters.isActive;
  }

  const automations = await prisma.automation.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });

  return automations;
}
```

### 2. Criar Automação

```typescript
async createAutomation(
  tenantId: number,
  data: CreateAutomationDto
): Promise<Automation> {
  const automation = await prisma.automation.create({
    data: {
      name: data.name,
      type: data.type,
      trigger: data.trigger,
      action: data.action,
      isActive: data.isActive ?? true,
      tenantId,
    },
  });

  return automation;
}
```

### 3. Buscar Automações Ativas por Gatilho

```typescript
async findActiveAutomationsByTrigger(
  tenantId: number,
  triggerType: string
): Promise<Automation[]> {
  const automations = await prisma.automation.findMany({
    where: {
      tenantId,
      isActive: true,
      trigger: {
        path: ['type'],
        equals: triggerType,
      },
    },
  });

  return automations;
}
```

---

## Estrutura JSON

### Trigger (JSON)
```json
{
  "type": "deadline_approaching",
  "config": {
    "daysBefore": 2
  }
}
```

### Action (JSON)
```json
{
  "type": "send_email",
  "config": {
    "template": "deadline_reminder",
    "recipients": ["advogado@exemplo.com"]
  }
}
```

---

## Queries JSON no Prisma

### Buscar por Tipo de Gatilho

```typescript
// Prisma não suporta queries JSON complexas diretamente
// Solução: Filtrar em memória ou usar raw query

async findAutomationsByTriggerType(
  tenantId: number,
  triggerType: string
): Promise<Automation[]> {
  const automations = await prisma.automation.findMany({
    where: {
      tenantId,
      isActive: true,
    },
  });

  // Filtrar em memória
  return automations.filter((auto) => {
    const trigger = auto.trigger as any;
    return trigger?.type === triggerType;
  });
}
```

**Alternativa com Raw Query (PostgreSQL):**
```typescript
async findAutomationsByTriggerTypeRaw(
  tenantId: number,
  triggerType: string
): Promise<Automation[]> {
  const result = await prisma.$queryRaw<Automation[]>`
    SELECT * FROM automations
    WHERE "tenantId" = ${tenantId}
    AND "isActive" = true
    AND trigger->>'type' = ${triggerType}
  `;

  return result;
}
```

---

## Índices Recomendados

```prisma
@@index([tenantId])
@@index([type])
@@index([isActive])
@@index([tenantId, isActive]) // Para queries frequentes
```

---

## Performance

### Cache de Automações Ativas

```typescript
// Cache em Redis para automações ativas
async getActiveAutomationsCached(tenantId: number): Promise<Automation[]> {
  const cacheKey = `automations:${tenantId}:active`;
  const cached = await redis.get(cacheKey);

  if (cached) {
    return JSON.parse(cached);
  }

  const automations = await prisma.automation.findMany({
    where: {
      tenantId,
      isActive: true,
    },
  });

  await redis.setex(cacheKey, 3600, JSON.stringify(automations)); // Cache por 1 hora
  return automations;
}
```

**Invalidar cache quando:**
- Automação criada/atualizada/excluída
- Status de automação alterado
