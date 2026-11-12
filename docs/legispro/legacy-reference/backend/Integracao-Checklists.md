# Integração Banco de Dados - Checklists

## Estrutura de Dados (Prisma Schema)

### Model Checklist

```prisma
model Checklist {
  id        Int      @id @default(autoincrement())
  name      String
  actionType String
  items     Json     // Array de ChecklistItem
  isActive  Boolean  @default(true)
  tenantId  Int
  tenant    Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([tenantId])
  @@index([actionType])
  @@index([isActive])
  @@index([tenantId, actionType, isActive]) // Para queries frequentes
  @@map("checklists")
}
```

---

## Queries Prisma Necessárias

### 1. Listar Checklists

```typescript
async listChecklists(
  tenantId: number,
  filters?: { actionType?: string; isActive?: boolean }
): Promise<Checklist[]> {
  const where: any = { tenantId };

  if (filters?.actionType) {
    where.actionType = filters.actionType;
  }

  if (filters?.isActive !== undefined) {
    where.isActive = filters.isActive;
  }

  const checklists = await prisma.checklist.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });

  return checklists;
}
```

### 2. Criar Checklist

```typescript
async createChecklist(
  tenantId: number,
  data: CreateChecklistDto
): Promise<Checklist> {
  // Validar e normalizar items (gerar IDs, ordenar)
  const normalizedItems = normalizeChecklistItems(data.items);

  const checklist = await prisma.checklist.create({
    data: {
      name: data.name,
      actionType: data.actionType,
      items: normalizedItems,
      isActive: data.isActive ?? true,
      tenantId,
    },
  });

  return checklist;
}
```

### 3. Normalizar Items

```typescript
function normalizeChecklistItems(items: ChecklistItem[]): ChecklistItem[] {
  return items.map((item, index) => {
    const normalized: ChecklistItem = {
      id: item.id || `item-${Date.now()}-${index}`,
      title: item.title,
      description: item.description,
      isRequired: item.isRequired ?? false,
      order: item.order ?? index,
      defaultDeadline: item.defaultDeadline,
      subtasks: item.subtasks
        ? item.subtasks.map((subtask, subIndex) => ({
            id: subtask.id || `sub-${Date.now()}-${index}-${subIndex}`,
            title: subtask.title,
            description: subtask.description,
            isRequired: subtask.isRequired ?? false,
            order: subtask.order ?? subIndex,
            defaultDeadline: subtask.defaultDeadline,
            subtasks: [], // Subtarefas não podem ter subtarefas aninhadas
          }))
        : undefined,
    };

    return normalized;
  });
}
```

---

## Estrutura JSON de Items

```json
[
  {
    "id": "item1",
    "title": "Revisar documentos",
    "description": "Verificar todos os documentos do processo",
    "isRequired": true,
    "order": 0,
    "defaultDeadline": 7,
    "subtasks": [
      {
        "id": "sub1",
        "title": "Verificar petição inicial",
        "isRequired": true,
        "order": 0
      },
      {
        "id": "sub2",
        "title": "Verificar documentos anexos",
        "isRequired": false,
        "order": 1
      }
    ]
  },
  {
    "id": "item2",
    "title": "Preparar defesa",
    "isRequired": true,
    "order": 1,
    "defaultDeadline": 14,
    "subtasks": []
  }
]
```

---

## Validações

### Validação de Estrutura

```typescript
function validateChecklistItems(items: ChecklistItem[]): void {
  if (items.length === 0) {
    throw new BadRequestException('Checklist deve ter pelo menos um item');
  }

  for (const item of items) {
    if (!item.title || item.title.trim().length === 0) {
      throw new BadRequestException('Todos os itens devem ter um título');
    }

    // Validar subtarefas
    if (item.subtasks) {
      for (const subtask of item.subtasks) {
        if (!subtask.title || subtask.title.trim().length === 0) {
          throw new BadRequestException('Todas as subtarefas devem ter um título');
        }

        // Subtarefas não podem ter subtarefas
        if (subtask.subtasks && subtask.subtasks.length > 0) {
          throw new BadRequestException('Subtarefas não podem ter subtarefas aninhadas');
        }
      }
    }
  }
}
```

---

## Índices Recomendados

```prisma
@@index([tenantId])
@@index([actionType])
@@index([isActive])
@@index([tenantId, actionType, isActive]) // Para buscar checklist ativo por tipo de ação
```

---

## Performance

### Cache de Checklists Ativos

```typescript
async getActiveChecklistByActionTypeCached(
  tenantId: number,
  actionType: string
): Promise<Checklist | null> {
  const cacheKey = `checklist:${tenantId}:${actionType}:active`;
  const cached = await redis.get(cacheKey);

  if (cached) {
    return JSON.parse(cached);
  }

  const checklist = await prisma.checklist.findFirst({
    where: {
      tenantId,
      actionType,
      isActive: true,
    },
    orderBy: { createdAt: 'desc' }, // Mais recente primeiro
  });

  if (checklist) {
    await redis.setex(cacheKey, 3600, JSON.stringify(checklist)); // Cache por 1 hora
  }

  return checklist;
}
```

**Invalidar cache quando:**
- Checklist criado/atualizado/excluído
- Status de checklist alterado
