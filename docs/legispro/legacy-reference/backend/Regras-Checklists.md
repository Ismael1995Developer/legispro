# Regras de Negócio - Checklists

## Visão Geral

Este documento descreve todas as regras de negócio, validações e casos especiais para o módulo de checklists por ação.

---

## Regras de Acesso

### Quem Pode Gerenciar Checklists

1. **GLOBAL_ADMIN**
   - Pode gerenciar checklists de todos os tenants
   - Não precisa de permissões específicas

2. **TENANT_ADMIN**
   - Pode gerenciar checklists apenas do seu tenant
   - Não precisa de permissões específicas

3. **ADMIN (role admin)**
   - Pode gerenciar checklists se tiver permissão `settings:*`
   - Filtro automático por `tenantId`

4. **Outros Roles**
   - Podem visualizar checklists (qualquer usuário autenticado)
   - Precisam de permissão `settings:update` para modificar

---

## Validações de Negócio

### 1. Nome Único por Tenant

**Regra**: Cada nome de checklist deve ser único dentro de um tenant.

**Validação:**
```typescript
const existing = await prisma.checklist.findFirst({
  where: {
    name: data.name,
    tenantId: currentUser.tenantId,
    id: { not: checklistId },
  },
});

if (existing) {
  throw new ConflictException('Nome do checklist já está em uso neste tenant');
}
```

---

### 2. Validação de Items

**Regra**: Checklist deve ter pelo menos um item válido.

**Validações:**
- Todos os itens devem ter título
- Ordem deve ser sequencial (0, 1, 2, ...)
- Subtarefas não podem ter subtarefas aninhadas
- IDs devem ser únicos

**Implementação:**
```typescript
function validateChecklistItems(items: ChecklistItem[]): void {
  if (items.length === 0) {
    throw new BadRequestException('Checklist deve ter pelo menos um item');
  }

  const itemIds = new Set<string>();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];

    // Validar título
    if (!item.title || item.title.trim().length === 0) {
      throw new BadRequestException(`Item ${i + 1} deve ter um título`);
    }

    // Validar ID único
    if (item.id) {
      if (itemIds.has(item.id)) {
        throw new BadRequestException(`ID duplicado: ${item.id}`);
      }
      itemIds.add(item.id);
    }

    // Validar ordem
    if (item.order !== i) {
      throw new BadRequestException(`Ordem inválida no item ${i + 1}. Esperado: ${i}`);
    }

    // Validar subtarefas
    if (item.subtasks) {
      for (let j = 0; j < item.subtasks.length; j++) {
        const subtask = item.subtasks[j];

        if (!subtask.title || subtask.title.trim().length === 0) {
          throw new BadRequestException(
            `Subtarefa ${j + 1} do item ${i + 1} deve ter um título`
          );
        }

        // Subtarefas não podem ter subtarefas
        if (subtask.subtasks && subtask.subtasks.length > 0) {
          throw new BadRequestException(
            'Subtarefas não podem ter subtarefas aninhadas'
          );
        }

        // Validar ordem de subtarefa
        if (subtask.order !== j) {
          throw new BadRequestException(
            `Ordem inválida na subtarefa ${j + 1} do item ${i + 1}`
          );
        }
      }
    }
  }
}
```

---

### 3. Normalização de Items

**Regra**: Items devem ser normalizados antes de salvar (gerar IDs, ordenar).

**Implementação:**
```typescript
function normalizeChecklistItems(items: ChecklistItem[]): ChecklistItem[] {
  return items.map((item, index) => {
    const normalized: ChecklistItem = {
      id: item.id || `item-${Date.now()}-${index}`,
      title: item.title.trim(),
      description: item.description?.trim(),
      isRequired: item.isRequired ?? false,
      order: index,
      defaultDeadline: item.defaultDeadline && item.defaultDeadline > 0
        ? item.defaultDeadline
        : undefined,
      subtasks: item.subtasks
        ? item.subtasks
            .map((subtask, subIndex) => ({
              id: subtask.id || `sub-${Date.now()}-${index}-${subIndex}`,
              title: subtask.title.trim(),
              description: subtask.description?.trim(),
              isRequired: subtask.isRequired ?? false,
              order: subIndex,
              defaultDeadline: subtask.defaultDeadline && subtask.defaultDeadline > 0
                ? subtask.defaultDeadline
                : undefined,
              subtasks: undefined, // Sempre undefined para subtarefas
            }))
            .filter((subtask) => subtask.title.length > 0) // Remover subtarefas vazias
        : undefined,
    };

    return normalized;
  }).filter((item) => item.title.length > 0); // Remover itens vazios
}
```

---

### 4. Aplicação de Checklist

**Regra**: Ao criar um processo, aplicar checklist correspondente ao tipo de ação.

**Processo:**
1. Buscar checklist ativo para o tipo de ação
2. Criar instância do checklist para o processo
3. Criar tarefas baseadas nos items do checklist
4. Aplicar prazos padrão (se especificados)

**Implementação:**
```typescript
async applyChecklistToProcess(
  tenantId: number,
  processId: number,
  actionType: string
): Promise<void> {
  const checklist = await getActiveChecklistByActionTypeCached(tenantId, actionType);

  if (!checklist) {
    return; // Sem checklist para este tipo de ação
  }

  // Criar instância do checklist
  const checklistInstance = await prisma.processChecklist.create({
    data: {
      processId,
      checklistId: checklist.id,
      tenantId,
    },
  });

  // Criar tarefas baseadas nos items
  for (const item of checklist.items) {
    const deadline = item.defaultDeadline
      ? addDays(new Date(), item.defaultDeadline)
      : null;

    await prisma.task.create({
      data: {
        title: item.title,
        description: item.description,
        processId,
        checklistItemId: item.id,
        isRequired: item.isRequired,
        deadline,
        tenantId,
      },
    });

    // Criar subtarefas
    if (item.subtasks) {
      for (const subtask of item.subtasks) {
        const subtaskDeadline = subtask.defaultDeadline
          ? addDays(new Date(), subtask.defaultDeadline)
          : deadline; // Herdar prazo do item pai se não especificado

        await prisma.task.create({
          data: {
            title: subtask.title,
            description: subtask.description,
            processId,
            checklistItemId: subtask.id,
            parentTaskId: taskId, // Referência à tarefa pai
            isRequired: subtask.isRequired,
            deadline: subtaskDeadline,
            tenantId,
          },
        });
      }
    }
  }
}
```

---

## Casos Especiais

### Múltiplos Checklists para Mesmo Tipo de Ação

**Regra**: Se houver múltiplos checklists ativos para o mesmo tipo de ação, usar o mais recente.

**Implementação:**
```typescript
async getActiveChecklistByActionType(
  tenantId: number,
  actionType: string
): Promise<Checklist | null> {
  return await prisma.checklist.findFirst({
    where: {
      tenantId,
      actionType,
      isActive: true,
    },
    orderBy: { createdAt: 'desc' }, // Mais recente primeiro
  });
}
```

---

### Checklist Sem Items

**Regra**: Checklist pode ser criado sem items, mas não pode ser aplicado até ter items.

**Validação:**
```typescript
if (checklist.items.length === 0) {
  throw new BadRequestException('Checklist não pode ser aplicado sem items');
}
```

---

## Performance

### Limite de Items por Checklist

**Regra**: Limitar número de items para evitar problemas de performance.

**Implementação:**
```typescript
const MAX_ITEMS_PER_CHECKLIST = 100;

if (items.length > MAX_ITEMS_PER_CHECKLIST) {
  throw new BadRequestException(
    `Checklist não pode ter mais de ${MAX_ITEMS_PER_CHECKLIST} items`
  );
}
```

---

## Auditoria

### Operações Auditadas

1. Criação de checklist
2. Atualização de checklist
3. Exclusão de checklist
4. Aplicação de checklist a processo

---

## Segurança

### Validação de Estrutura Aninhada

**Regra**: Limitar profundidade de aninhamento para evitar problemas.

**Implementação:**
```typescript
const MAX_NESTING_DEPTH = 1; // Apenas um nível (item -> subtarefa)

function validateNestingDepth(items: ChecklistItem[], depth: number = 0): void {
  if (depth > MAX_NESTING_DEPTH) {
    throw new BadRequestException('Profundidade de aninhamento excedida');
  }

  for (const item of items) {
    if (item.subtasks && item.subtasks.length > 0) {
      validateNestingDepth(item.subtasks, depth + 1);
    }
  }
}
```
