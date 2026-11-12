# Regras de Negócio - Automações

## Visão Geral

Este documento descreve todas as regras de negócio, validações e casos especiais para o módulo de automações.

---

## Regras de Acesso

### Quem Pode Gerenciar Automações

1. **GLOBAL_ADMIN**
   - Pode gerenciar automações de todos os tenants
   - Não precisa de permissões específicas

2. **TENANT_ADMIN**
   - Pode gerenciar automações apenas do seu tenant
   - Não precisa de permissões específicas

3. **ADMIN (role admin)**
   - Pode gerenciar automações se tiver permissão `settings:*`
   - Filtro automático por `tenantId`

4. **Outros Roles**
   - Precisam de permissões específicas (`settings:view`, `settings:create`, etc.)
   - Filtro automático por `tenantId`

---

## Validações de Negócio

### 1. Nome Único por Tenant

**Regra**: Cada nome de automação deve ser único dentro de um tenant.

**Validação:**
```typescript
const existing = await prisma.automation.findFirst({
  where: {
    name: data.name,
    tenantId: currentUser.tenantId,
    id: { not: automationId },
  },
});

if (existing) {
  throw new ConflictException('Nome da automação já está em uso neste tenant');
}
```

---

### 2. Validação de Trigger

**Regra**: Trigger deve ser válido e configurado corretamente.

**Validações por Tipo:**

#### deadline_approaching
- `daysBefore` é obrigatório
- `daysBefore` deve ser >= 1

#### status_change
- `statusFrom` e `statusTo` são opcionais
- Se ambos fornecidos, devem ser diferentes

#### new_process
- `processType` é opcional
- Se fornecido, deve ser um tipo válido

**Implementação:**
```typescript
function validateTrigger(trigger: AutomationTrigger): void {
  switch (trigger.type) {
    case 'deadline_approaching':
      if (!trigger.config.daysBefore || trigger.config.daysBefore < 1) {
        throw new BadRequestException('daysBefore deve ser >= 1');
      }
      break;
    case 'status_change':
      if (trigger.config.statusFrom && trigger.config.statusTo) {
        if (trigger.config.statusFrom === trigger.config.statusTo) {
          throw new BadRequestException('Status anterior e novo devem ser diferentes');
        }
      }
      break;
  }
}
```

---

### 3. Validação de Action

**Regra**: Action deve ser válida e configurada corretamente.

**Validações por Tipo:**

#### send_email / send_whatsapp
- `recipients` deve ser array não vazio
- Cada recipient deve ser válido (e-mail ou telefone)

#### create_task
- `taskTitle` é obrigatório

#### send_notification
- `notificationMessage` é obrigatório

**Implementação:**
```typescript
function validateAction(action: AutomationAction): void {
  switch (action.type) {
    case 'send_email':
    case 'send_whatsapp':
      if (!action.config.recipients || action.config.recipients.length === 0) {
        throw new BadRequestException('Destinatários são obrigatórios');
      }
      // Validar formato de cada recipient
      break;
    case 'create_task':
      if (!action.config.taskTitle || action.config.taskTitle.trim().length === 0) {
        throw new BadRequestException('Título da tarefa é obrigatório');
      }
      break;
    case 'send_notification':
      if (!action.config.notificationMessage || action.config.notificationMessage.trim().length === 0) {
        throw new BadRequestException('Mensagem da notificação é obrigatória');
      }
      break;
  }
}
```

---

### 4. Execução de Automações

**Regra**: Apenas automações ativas são executadas.

**Processo:**
1. Evento ocorre no sistema (ex: novo processo criado)
2. Buscar automações ativas com trigger correspondente
3. Para cada automação:
   - Avaliar condições do trigger
   - Se corresponder, executar action
   - Registrar execução (opcional)

**Implementação:**
```typescript
async executeAutomations(
  tenantId: number,
  eventType: string,
  eventData: any
): Promise<void> {
  const automations = await findActiveAutomationsByTrigger(tenantId, eventType);

  for (const automation of automations) {
    const shouldExecute = evaluateTrigger(automation.trigger, eventData);

    if (shouldExecute) {
      await executeAction(automation.action, eventData);
      
      // Registrar execução (opcional)
      await logAutomationExecution(automation.id, eventData);
    }
  }
}

function evaluateTrigger(trigger: AutomationTrigger, eventData: any): boolean {
  switch (trigger.type) {
    case 'new_process':
      if (trigger.config.processType) {
        return eventData.processType === trigger.config.processType;
      }
      return true; // Sem filtro de tipo

    case 'deadline_approaching':
      const daysUntilDeadline = calculateDaysUntilDeadline(eventData.deadline);
      return daysUntilDeadline <= trigger.config.daysBefore;

    case 'status_change':
      if (trigger.config.statusFrom) {
        if (eventData.statusFrom !== trigger.config.statusFrom) {
          return false;
        }
      }
      if (trigger.config.statusTo) {
        if (eventData.statusTo !== trigger.config.statusTo) {
          return false;
        }
      }
      return true;

    default:
      return false;
  }
}
```

---

## Casos Especiais

### Múltiplas Automações para Mesmo Evento

**Regra**: Se múltiplas automações corresponderem ao mesmo evento, todas devem ser executadas.

**Implementação:**
- Executar todas as automações correspondentes
- Não interromper execução se uma falhar
- Registrar falhas individualmente

---

### Automação Desativada Durante Execução

**Regra**: Se automação for desativada durante execução, a execução atual deve continuar, mas novas execuções não devem ser iniciadas.

**Implementação:**
- Verificar `isActive` antes de executar
- Não verificar novamente durante execução

---

## Performance

### Limite de Automações por Tenant

**Regra**: Limitar número de automações ativas por tenant para evitar sobrecarga.

**Implementação:**
```typescript
const MAX_ACTIVE_AUTOMATIONS = 50;

async validateAutomationLimit(tenantId: number): Promise<void> {
  const count = await prisma.automation.count({
    where: {
      tenantId,
      isActive: true,
    },
  });

  if (count >= MAX_ACTIVE_AUTOMATIONS) {
    throw new BadRequestException(
      `Limite de ${MAX_ACTIVE_AUTOMATIONS} automações ativas atingido`
    );
  }
}
```

---

## Auditoria

### Operações Auditadas

1. Criação de automação
2. Atualização de automação
3. Exclusão de automação
4. Ativação/desativação
5. Execução de automação (opcional, para debug)

---

## Segurança

### Validação de Templates

**Regra**: Templates referenciados em actions devem existir e ser válidos.

**Implementação:**
```typescript
async validateTemplate(templateName: string, type: 'email' | 'whatsapp'): Promise<boolean> {
  const template = await prisma.template.findFirst({
    where: {
      name: templateName,
      type,
    },
  });

  return template !== null;
}
```
