# Integração Banco de Dados - Parâmetros Financeiros

## Estrutura de Dados (Prisma Schema)

### Model FeeRule

```prisma
model FeeRule {
  id         Int      @id @default(autoincrement())
  name       String
  actionType String?
  baseType   String   // fixed, percentage, mixed
  fixedValue Float?
  percentage Float?
  minimumFee Float?
  riskLevel  String?  // low, medium, high
  conditions Json?    // Array de FeeCondition
  isActive   Boolean  @default(true)
  tenantId   Int
  tenant     Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  @@index([tenantId])
  @@index([isActive])
  @@index([actionType])
  @@map("fee_rules")
}
```

**Nota**: `conditions` é armazenado como JSON. Estrutura:
```json
[
  {
    "id": "cond1",
    "field": "case_value",
    "operator": "gt",
    "value": 100000,
    "thenPercentage": 15,
    "thenFixed": null
  }
]
```

---

## Queries Prisma Necessárias

### 1. Listar Regras

```typescript
async listFeeRules(tenantId: number) {
  const rules = await prisma.feeRule.findMany({
    where: { tenantId },
    orderBy: { createdAt: 'desc' },
  });

  return rules;
}
```

### 2. Criar Regra

```typescript
async createFeeRule(data: CreateFeeRuleDto, tenantId: number) {
  const rule = await prisma.feeRule.create({
    data: {
      name: data.name,
      actionType: data.actionType,
      baseType: data.baseType,
      fixedValue: data.fixedValue,
      percentage: data.percentage,
      minimumFee: data.minimumFee,
      riskLevel: data.riskLevel,
      conditions: data.conditions || [],
      isActive: data.isActive ?? true,
      tenantId,
    },
  });

  return rule;
}
```

### 3. Calcular Honorários

```typescript
async calculateFee(input: FeeSimulationInput, tenantId: number): Promise<FeeCalculation> {
  // Buscar regras ativas que correspondem aos critérios
  const where: any = {
    tenantId,
    isActive: true,
  };

  if (input.actionType) {
    where.actionType = input.actionType;
  }

  if (input.riskLevel) {
    where.riskLevel = input.riskLevel;
  }

  const rules = await prisma.feeRule.findMany({
    where,
    orderBy: { createdAt: 'desc' }, // Regra mais recente primeiro
  });

  if (rules.length === 0) {
    throw new NotFoundException('Nenhuma regra ativa encontrada para os critérios informados');
  }

  // Aplicar primeira regra que corresponder (ou regra padrão)
  const rule = rules[0];

  // Avaliar condições
  let finalPercentage = rule.percentage || 0;
  let finalFixed = rule.fixedValue || 0;

  if (rule.conditions && Array.isArray(rule.conditions)) {
    for (const condition of rule.conditions) {
      if (evaluateCondition(condition, input)) {
        if (condition.thenPercentage !== undefined) {
          finalPercentage = condition.thenPercentage;
        }
        if (condition.thenFixed !== undefined) {
          finalFixed = condition.thenFixed;
        }
        break; // Primeira condição que corresponder
      }
    }
  }

  // Calcular valores
  const percentageAmount = input.caseValue * (finalPercentage / 100);
  const fixedAmount = finalFixed;
  const total = percentageAmount + fixedAmount;
  const finalValue = Math.max(total, rule.minimumFee || 0);

  return {
    baseValue: input.caseValue,
    percentage: finalPercentage,
    fixedValue: finalFixed,
    minimumFee: rule.minimumFee || 0,
    finalValue,
    appliedRule: rule,
    breakdown: {
      percentageAmount,
      fixedAmount,
      minimumApplied: finalValue === rule.minimumFee,
    },
  };
}

function evaluateCondition(condition: FeeCondition, input: FeeSimulationInput): boolean {
  switch (condition.field) {
    case 'case_value':
      return compareValues(input.caseValue, condition.operator, condition.value as number);
    case 'risk_level':
      return input.riskLevel === condition.value;
    case 'action_type':
      return input.actionType === condition.value;
    default:
      return false;
  }
}

function compareValues(value: number, operator: string, target: number): boolean {
  switch (operator) {
    case 'gt':
      return value > target;
    case 'gte':
      return value >= target;
    case 'lt':
      return value < target;
    case 'lte':
      return value <= target;
    case 'eq':
      return value === target;
    default:
      return false;
  }
}
```

---

## Validações

### Validação de Regra

```typescript
function validateFeeRule(data: FeeRuleFormData): void {
  if (!data.name.trim()) {
    throw new BadRequestException('Nome da regra é obrigatório');
  }

  if (data.baseType === 'fixed' || data.baseType === 'mixed') {
    if (!data.fixedValue || data.fixedValue < 0) {
      throw new BadRequestException('Valor fixo deve ser maior ou igual a zero');
    }
  }

  if (data.baseType === 'percentage' || data.baseType === 'mixed') {
    if (!data.percentage || data.percentage < 0 || data.percentage > 100) {
      throw new BadRequestException('Percentual deve estar entre 0 e 100');
    }
  }

  if (data.minimumFee && data.minimumFee < 0) {
    throw new BadRequestException('Honorário mínimo deve ser maior ou igual a zero');
  }

  // Validar condições
  if (data.conditions) {
    for (const condition of data.conditions) {
      if (!['case_value', 'risk_level', 'action_type'].includes(condition.field)) {
        throw new BadRequestException(`Campo inválido na condição: ${condition.field}`);
      }

      if (!['gt', 'gte', 'lt', 'lte', 'eq'].includes(condition.operator)) {
        throw new BadRequestException(`Operador inválido: ${condition.operator}`);
      }
    }
  }
}
```

---

## Índices Recomendados

```prisma
@@index([tenantId])
@@index([isActive])
@@index([actionType])
@@index([riskLevel])
@@index([tenantId, isActive, actionType]) // Para queries de cálculo
```

---

## Performance

### Cache de Regras Ativas

```typescript
// Cache em Redis para regras ativas
async getActiveRulesCached(tenantId: number): Promise<FeeRule[]> {
  const cacheKey = `fee-rules:${tenantId}:active`;
  const cached = await redis.get(cacheKey);
  
  if (cached) {
    return JSON.parse(cached);
  }

  const rules = await prisma.feeRule.findMany({
    where: { tenantId, isActive: true },
  });

  await redis.setex(cacheKey, 3600, JSON.stringify(rules)); // Cache por 1 hora
  return rules;
}
```

**Invalidar cache quando:**
- Regra criada/atualizada/excluída
- Status de regra alterado
