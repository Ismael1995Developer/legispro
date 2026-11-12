# Regras de Negócio - Parâmetros Financeiros

## Visão Geral

Este documento descreve todas as regras de negócio, validações e casos especiais para o módulo de parâmetros financeiros (regras de honorários).

---

## Regras de Acesso

### Quem Pode Gerenciar Regras

1. **GLOBAL_ADMIN**
   - Pode gerenciar regras de todos os tenants
   - Não precisa de permissões específicas

2. **TENANT_ADMIN**
   - Pode gerenciar regras apenas do seu tenant
   - Não precisa de permissões específicas

3. **ADMIN (role admin)**
   - Pode gerenciar regras se tiver permissão `settings:*`
   - Filtro automático por `tenantId`

4. **Outros Roles**
   - Precisam de permissões específicas (`settings:view`, `settings:create`, etc.)
   - Filtro automático por `tenantId`

---

## Validações de Negócio

### 1. Nome Único por Tenant

**Regra**: Cada nome de regra deve ser único dentro de um tenant.

**Validação:**
```typescript
const existing = await prisma.feeRule.findFirst({
  where: {
    name: data.name,
    tenantId: currentUser.tenantId,
    id: { not: ruleId },
  },
});

if (existing) {
  throw new ConflictException('Nome da regra já está em uso neste tenant');
}
```

---

### 2. Validação de Tipo Base

**Regra**: Dependendo do `baseType`, campos específicos são obrigatórios.

**Validação:**
```typescript
if (data.baseType === 'fixed' || data.baseType === 'mixed') {
  if (!data.fixedValue || data.fixedValue < 0) {
    throw new BadRequestException('Valor fixo é obrigatório e deve ser >= 0');
  }
}

if (data.baseType === 'percentage' || data.baseType === 'mixed') {
  if (!data.percentage || data.percentage < 0 || data.percentage > 100) {
    throw new BadRequestException('Percentual é obrigatório e deve estar entre 0 e 100');
  }
}
```

---

### 3. Honorário Mínimo

**Regra**: Honorário mínimo deve ser >= 0 e <= valor calculado (validação opcional).

**Validação:**
```typescript
if (data.minimumFee && data.minimumFee < 0) {
  throw new BadRequestException('Honorário mínimo deve ser >= 0');
}
```

---

### 4. Validação de Condições

**Regra**: Condições devem ser válidas e consistentes.

**Validações:**
- Campo deve ser válido: `case_value`, `risk_level`, `action_type`
- Operador deve ser válido: `gt`, `gte`, `lt`, `lte`, `eq`
- Valor deve corresponder ao tipo do campo:
  - `case_value`: número
  - `risk_level`: string ('low', 'medium', 'high')
  - `action_type`: string

**Exemplo:**
```typescript
function validateCondition(condition: FeeCondition): void {
  if (!['case_value', 'risk_level', 'action_type'].includes(condition.field)) {
    throw new BadRequestException(`Campo inválido: ${condition.field}`);
  }

  if (!['gt', 'gte', 'lt', 'lte', 'eq'].includes(condition.operator)) {
    throw new BadRequestException(`Operador inválido: ${condition.operator}`);
  }

  if (condition.field === 'case_value') {
    if (typeof condition.value !== 'number' || condition.value < 0) {
      throw new BadRequestException('Valor da causa deve ser um número >= 0');
    }
  }

  if (condition.field === 'risk_level') {
    if (!['low', 'medium', 'high'].includes(condition.value as string)) {
      throw new BadRequestException('Nível de risco inválido');
    }
  }
}
```

---

## Lógica de Cálculo

### Ordem de Aplicação

1. **Buscar Regras Ativas**
   - Filtrar por `tenantId`
   - Filtrar por `isActive = true`
   - Filtrar por `actionType` (se fornecido)
   - Filtrar por `riskLevel` (se fornecido)

2. **Selecionar Regra**
   - Primeira regra que corresponder aos critérios
   - Se múltiplas regras corresponderem, usar a mais recente (ou mais específica)

3. **Avaliar Condições**
   - Avaliar condições em ordem
   - Primeira condição que corresponder aplica seus valores
   - Se nenhuma condição corresponder, usar valores base da regra

4. **Calcular Honorário**
   - Aplicar fórmula baseada em `baseType`
   - Aplicar honorário mínimo se necessário

### Fórmulas de Cálculo

#### Tipo: Fixed
```typescript
const finalValue = Math.max(fixedValue, minimumFee || 0);
```

#### Tipo: Percentage
```typescript
const percentageAmount = caseValue * (percentage / 100);
const finalValue = Math.max(percentageAmount, minimumFee || 0);
```

#### Tipo: Mixed
```typescript
const percentageAmount = caseValue * (percentage / 100);
const total = fixedValue + percentageAmount;
const finalValue = Math.max(total, minimumFee || 0);
```

---

## Regras Condicionais

### Exemplo de Regra Condicional

**Regra**: "Se valor da causa > R$ 100.000, aplicar 15% ao invés de 20%"

**Estrutura:**
```json
{
  "baseType": "percentage",
  "percentage": 20,
  "minimumFee": 1000,
  "conditions": [
    {
      "field": "case_value",
      "operator": "gt",
      "value": 100000,
      "thenPercentage": 15
    }
  ]
}
```

**Cálculo:**
- Valor da causa: R$ 150.000
- Condição corresponde? Sim (150.000 > 100.000)
- Aplicar: 15% (da condição)
- Resultado: R$ 22.500
- Aplicar mínimo? Não (22.500 > 1.000)
- **Final: R$ 22.500**

---

## Casos Especiais

### Múltiplas Regras Correspondentes

**Regra**: Se múltiplas regras corresponderem aos critérios, usar a mais específica.

**Prioridade:**
1. Regra com `actionType` + `riskLevel` correspondentes
2. Regra com apenas `actionType` correspondente
3. Regra com apenas `riskLevel` correspondente
4. Regra sem filtros (padrão)

**Implementação:**
```typescript
function selectBestRule(rules: FeeRule[], input: FeeSimulationInput): FeeRule {
  // Ordenar por especificidade
  const scored = rules.map((rule) => {
    let score = 0;
    if (rule.actionType === input.actionType) score += 2;
    if (rule.riskLevel === input.riskLevel) score += 1;
    return { rule, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0].rule;
}
```

---

### Sem Regras Ativas

**Regra**: Se não houver regras ativas, retornar erro ou usar valores padrão.

**Implementação:**
```typescript
if (rules.length === 0) {
  // Opção 1: Retornar erro
  throw new NotFoundException('Nenhuma regra ativa encontrada');

  // Opção 2: Usar valores padrão
  return {
    baseValue: input.caseValue,
    percentage: 20, // Padrão
    fixedValue: 0,
    minimumFee: 0,
    finalValue: input.caseValue * 0.2,
    appliedRule: null,
  };
}
```

---

## Auditoria

### Operações Auditadas

1. Criação de regra
2. Atualização de regra
3. Exclusão de regra
4. Cálculo de honorários (opcional, para histórico)

---

## Performance

### Cache de Regras Ativas

**Regra**: Regras ativas devem ser cacheadas para melhor performance.

**Estratégia:**
- Cache por 1 hora
- Invalidar quando:
  - Regra criada/atualizada/excluída
  - Status de regra alterado

---

## Validações Adicionais

### Valores Máximos

**Regra**: Limitar valores para evitar erros.

```typescript
// Percentual máximo: 100%
if (data.percentage > 100) {
  throw new BadRequestException('Percentual não pode ser maior que 100%');
}

// Valor fixo máximo: R$ 1.000.000 (opcional)
if (data.fixedValue > 1000000) {
  throw new BadRequestException('Valor fixo muito alto');
}
```

---

## Migração de Dados

### Migração de Regras Legadas

Se houver regras em formato antigo:

```typescript
async migrateLegacyFeeRules() {
  const legacyRules = await prisma.legacyFeeRule.findMany();

  for (const legacy of legacyRules) {
    await prisma.feeRule.create({
      data: {
        name: legacy.name,
        baseType: legacy.type === 'FIXED' ? 'fixed' : 'percentage',
        fixedValue: legacy.fixedValue,
        percentage: legacy.percentage,
        minimumFee: legacy.minimum,
        tenantId: legacy.tenantId,
        isActive: legacy.active,
      },
    });
  }
}
```
