# Regras de Negócio - Regras de Risco Jurídico

## Visão Geral

Este documento descreve todas as regras de negócio, validações e casos especiais para o módulo de regras de risco jurídico.

---

## Regras de Acesso

### Quem Pode Gerenciar Regras de Risco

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
   - Podem visualizar regras (qualquer usuário autenticado)
   - Precisam de permissão `settings:update` para modificar

---

## Validações de Negócio

### 1. Nome Único por Tenant

**Regra**: Cada nome de regra deve ser único dentro de um tenant.

**Validação:**
```typescript
const existing = await prisma.riskRule.findFirst({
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

### 2. Validação de Critérios

**Regra**: Regra deve ter pelo menos um critério válido.

**Validações:**
- Campo deve ser válido: `case_value`, `client_type`, `complexity`, `custom`
- Operador deve ser válido: `gt`, `gte`, `lt`, `lte`, `eq`, `in`
- Valor deve corresponder ao tipo do campo
- Pontos devem ser >= 0

**Implementação:**
```typescript
function validateCriteria(criteria: RiskCriterion[]): void {
  if (criteria.length === 0) {
    throw new BadRequestException('Regra deve ter pelo menos um critério');
  }

  for (const criterion of criteria) {
    if (!['case_value', 'client_type', 'complexity', 'custom'].includes(criterion.field)) {
      throw new BadRequestException(`Campo inválido: ${criterion.field}`);
    }

    if (!['gt', 'gte', 'lt', 'lte', 'eq', 'in'].includes(criterion.operator)) {
      throw new BadRequestException(`Operador inválido: ${criterion.operator}`);
    }

    if (criterion.points < 0) {
      throw new BadRequestException('Pontos devem ser >= 0');
    }

    // Validar valor baseado no campo
    if (criterion.field === 'case_value') {
      if (typeof criterion.value !== 'number' || criterion.value < 0) {
        throw new BadRequestException('Valor da causa deve ser um número >= 0');
      }
    }

    if (criterion.field === 'client_type') {
      const validTypes = ['pessoa_fisica', 'pessoa_juridica', 'governo'];
      if (criterion.operator === 'eq') {
        if (!validTypes.includes(criterion.value as string)) {
          throw new BadRequestException('Tipo de cliente inválido');
        }
      } else if (criterion.operator === 'in') {
        if (!Array.isArray(criterion.value)) {
          throw new BadRequestException('Valor deve ser array para operador "in"');
        }
        for (const val of criterion.value) {
          if (!validTypes.includes(val)) {
            throw new BadRequestException(`Tipo de cliente inválido: ${val}`);
          }
        }
      }
    }
  }
}
```

---

### 3. Cálculo de Risco

**Regra**: Risco é calculado somando pontos de todos os critérios aplicados.

**Limites Padrão:**
- Baixo: 0-30 pontos
- Médio: 31-70 pontos
- Alto: 71+ pontos

**Implementação:**
```typescript
function calculateRiskLevel(totalPoints: number): 'low' | 'medium' | 'high' {
  if (totalPoints <= 30) {
    return 'low';
  } else if (totalPoints <= 70) {
    return 'medium';
  } else {
    return 'high';
  }
}
```

**Nota**: Limites podem ser configuráveis por tenant no futuro.

---

### 4. Aplicação de Regras

**Regra**: Apenas regras ativas são aplicadas no cálculo.

**Processo:**
1. Buscar todas as regras ativas do tenant
2. Filtrar por tipo de ação (se especificado)
3. Avaliar cada critério de cada regra
4. Somar pontos dos critérios aplicados
5. Classificar risco baseado em pontos totais

**Implementação:**
```typescript
async calculateRisk(
  tenantId: number,
  input: RiskPreviewInput
): Promise<RiskCalculation> {
  const rules = await getActiveRiskRulesCached(tenantId, input.actionType);

  let totalPoints = 0;
  const breakdown: RiskCalculation['breakdown'] = [];

  for (const rule of rules) {
    for (const criterion of rule.criteria) {
      const applied = evaluateCriterion(criterion, input);

      if (applied) {
        totalPoints += criterion.points;
        breakdown.push({
          criterion: `${rule.name}: ${getCriterionLabel(criterion)}`,
          points: criterion.points,
          applied: true,
        });
      } else {
        breakdown.push({
          criterion: `${rule.name}: ${getCriterionLabel(criterion)}`,
          points: 0,
          applied: false,
        });
      }
    }
  }

  const riskLevel = calculateRiskLevel(totalPoints);

  return {
    totalPoints,
    riskLevel,
    breakdown,
  };
}
```

---

## Casos Especiais

### Sem Regras Ativas

**Regra**: Se não houver regras ativas, retornar risco baixo (0 pontos).

**Implementação:**
```typescript
if (rules.length === 0) {
  return {
    totalPoints: 0,
    riskLevel: 'low',
    breakdown: [],
  };
}
```

---

### Múltiplas Regras Aplicáveis

**Regra**: Todas as regras aplicáveis devem ser avaliadas e seus pontos somados.

**Exemplo:**
- Regra 1: Valor > 100.000 → +20 pontos
- Regra 2: Cliente = PJ → +10 pontos
- Total: 30 pontos → Risco Baixo

---

## Performance

### Cache de Regras Ativas

**Regra**: Regras ativas devem ser cacheadas para melhor performance em cálculos frequentes.

**Estratégia:**
- Cache por 1 hora
- Invalidar quando regra criada/atualizada/excluída
- Invalidar quando status alterado

---

## Auditoria

### Operações Auditadas

1. Criação de regra
2. Atualização de regra
3. Exclusão de regra
4. Cálculo de risco (opcional, para histórico)

---

## Segurança

### Validação de Pontos

**Regra**: Limitar pontos máximos por critério para evitar manipulação.

**Implementação:**
```typescript
const MAX_POINTS_PER_CRITERION = 100;

if (criterion.points > MAX_POINTS_PER_CRITERION) {
  throw new BadRequestException(
    `Pontos por critério não podem exceder ${MAX_POINTS_PER_CRITERION}`
  );
}
```
