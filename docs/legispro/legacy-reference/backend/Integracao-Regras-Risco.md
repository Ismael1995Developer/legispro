# Integração Banco de Dados - Regras de Risco

## Estrutura de Dados (Prisma Schema)

### Model RiskRule

```prisma
model RiskRule {
  id        Int      @id @default(autoincrement())
  name      String
  actionType String?
  criteria  Json     // Array de RiskCriterion
  isActive  Boolean  @default(true)
  tenantId  Int
  tenant    Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([tenantId])
  @@index([actionType])
  @@index([isActive])
  @@index([tenantId, isActive, actionType]) // Para queries de cálculo
  @@map("risk_rules")
}
```

---

## Queries Prisma Necessárias

### 1. Listar Regras

```typescript
async listRiskRules(
  tenantId: number,
  filters?: { actionType?: string; isActive?: boolean }
): Promise<RiskRule[]> {
  const where: any = { tenantId };

  if (filters?.actionType) {
    where.actionType = filters.actionType;
  }

  if (filters?.isActive !== undefined) {
    where.isActive = filters.isActive;
  }

  const rules = await prisma.riskRule.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });

  return rules;
}
```

### 2. Criar Regra

```typescript
async createRiskRule(
  tenantId: number,
  data: CreateRiskRuleDto
): Promise<RiskRule> {
  const rule = await prisma.riskRule.create({
    data: {
      name: data.name,
      actionType: data.actionType,
      criteria: data.criteria,
      isActive: data.isActive ?? true,
      tenantId,
    },
  });

  return rule;
}
```

### 3. Buscar Regras Ativas para Cálculo

```typescript
async getActiveRulesForCalculation(
  tenantId: number,
  actionType?: string
): Promise<RiskRule[]> {
  const where: any = {
    tenantId,
    isActive: true,
  };

  if (actionType) {
    where.OR = [
      { actionType: null },
      { actionType },
    ];
  } else {
    where.actionType = null;
  }

  const rules = await prisma.riskRule.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });

  return rules;
}
```

---

## Estrutura JSON de Critérios

```json
[
  {
    "id": "crit1",
    "field": "case_value",
    "operator": "gt",
    "value": 100000,
    "points": 20
  },
  {
    "id": "crit2",
    "field": "client_type",
    "operator": "eq",
    "value": "pessoa_juridica",
    "points": 10
  }
]
```

---

## Índices Recomendados

```prisma
@@index([tenantId])
@@index([actionType])
@@index([isActive])
@@index([tenantId, isActive, actionType]) // Para queries de cálculo otimizadas
```

---

## Performance

### Cache de Regras Ativas

```typescript
async getActiveRiskRulesCached(
  tenantId: number,
  actionType?: string
): Promise<RiskRule[]> {
  const cacheKey = `risk-rules:${tenantId}:active${actionType ? `:${actionType}` : ''}`;
  const cached = await redis.get(cacheKey);

  if (cached) {
    return JSON.parse(cached);
  }

  const rules = await getActiveRulesForCalculation(tenantId, actionType);
  await redis.setex(cacheKey, 3600, JSON.stringify(rules)); // Cache por 1 hora

  return rules;
}
```

**Invalidar cache quando:**
- Regra criada/atualizada/excluída
- Status de regra alterado
