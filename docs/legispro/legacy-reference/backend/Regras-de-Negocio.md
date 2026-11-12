# Regras de Negócio - Usuários e Permissões

## Visão Geral

Este documento descreve todas as regras de negócio, validações e casos especiais para o módulo de usuários e permissões.

---

## Hierarquia de Permissões

### Cálculo de Permissões Efetivas

As permissões efetivas de um usuário são calculadas na seguinte ordem de precedência:

1. **Base: Permissões Padrão do Role**
   - Cada role (ADMIN, LAWYER, INTERN, etc.) tem permissões padrão definidas
   - Essas são as permissões base que todos os usuários do role têm

2. **Override 1: Permissões do Grupo**
   - Se o usuário estiver em um grupo, as permissões do grupo sobrescrevem as do role
   - Apenas permissões explicitamente definidas no grupo são aplicadas
   - Permissões não definidas no grupo mantêm o valor do role

3. **Override 2: Permissões Individuais**
   - Permissões individuais do usuário têm a maior precedência
   - Sobrescrevem tanto permissões do role quanto do grupo
   - Permissões não definidas individualmente mantêm o valor do grupo ou role

**Exemplo:**
- Role LAWYER tem `clients:view = true` (padrão)
- Grupo "Advogados Sênior" define `clients:view = true` (mantém)
- Usuário individual define `clients:view = false` (sobrescreve)
- **Resultado efetivo: `clients:view = false`**

---

## Regras de Acesso

### Quem Pode Gerenciar Usuários

1. **GLOBAL_ADMIN**
   - Pode gerenciar usuários de todos os tenants
   - Não precisa de permissões específicas
   - Ignora filtros de `tenantId`

2. **TENANT_ADMIN**
   - Pode gerenciar usuários apenas do seu tenant
   - Não precisa de permissões específicas
   - Filtro automático por `tenantId`

3. **ADMIN (role admin)**
   - Pode gerenciar usuários do tenant se tiver permissão `users:*`
   - Filtro automático por `tenantId`

4. **Outros Roles**
   - Precisam de permissões específicas (`users:view`, `users:create`, etc.)
   - Filtro automático por `tenantId`

### Permissões Necessárias por Operação

| Operação | Permissão Necessária | Exceções |
|----------|---------------------|----------|
| Listar usuários | `users:view` | TENANT_ADMIN, GLOBAL_ADMIN |
| Ver detalhes | `users:view` | Próprio usuário, TENANT_ADMIN, GLOBAL_ADMIN |
| Criar usuário | `users:create` | TENANT_ADMIN, GLOBAL_ADMIN |
| Atualizar usuário | `users:update` | Próprio usuário (campos limitados), TENANT_ADMIN, GLOBAL_ADMIN |
| Desativar usuário | `users:delete` | TENANT_ADMIN, GLOBAL_ADMIN |
| Gerenciar permissões | `users:update` | TENANT_ADMIN, GLOBAL_ADMIN |
| Gerenciar grupos | `users:create` / `users:update` | TENANT_ADMIN, GLOBAL_ADMIN |

---

## Validações de Negócio

### 1. Email Único por Tenant

**Regra**: Cada email deve ser único dentro de um tenant.

**Validação:**
```typescript
const existing = await prisma.user.findUnique({
  where: {
    email_tenantId: {
      email: data.email,
      tenantId: currentUser.tenantId,
    },
  },
});

if (existing && existing.id !== userId) {
  throw new ConflictException('Email já está em uso neste tenant');
}
```

**Exceção**: GLOBAL_ADMIN pode ter o mesmo email em diferentes tenants (se necessário).

---

### 2. Não Desativar Último ADMIN

**Regra**: Não é permitido desativar o último usuário com role `admin` ou `TENANT_ADMIN` de um tenant.

**Validação:**
```typescript
if (user.role === 'admin' || user.role === 'TENANT_ADMIN') {
  const adminCount = await prisma.user.count({
    where: {
      tenantId: user.tenantId,
      role: { in: ['admin', 'TENANT_ADMIN'] },
      is_active: true,
    },
  });

  if (adminCount <= 1) {
    throw new BadRequestException(
      'Não é possível desativar o último administrador do tenant'
    );
  }
}
```

**Aplicação**: Ao desativar usuário, ao alterar role de ADMIN para outro, ao excluir usuário ADMIN.

---

### 3. Não Alterar Role de GLOBAL_ADMIN

**Regra**: Apenas outro GLOBAL_ADMIN pode alterar o role de um GLOBAL_ADMIN.

**Validação:**
```typescript
if (targetUser.role === 'GLOBAL_ADMIN' && currentUser.role !== 'GLOBAL_ADMIN') {
  throw new ForbiddenException(
    'Apenas um administrador global pode alterar o role de outro administrador global'
  );
}
```

---

### 4. Grupos do Sistema

**Regra**: Grupos marcados como `isSystem = true` não podem ser:
- Editados (nome não pode ser alterado)
- Excluídos
- Ter permissões modificadas

**Validação:**
```typescript
if (group.isSystem) {
  throw new ForbiddenException('Não é possível modificar grupo do sistema');
}
```

**Exemplos de grupos do sistema:**
- "Administradores" (criado automaticamente)
- "Usuários Padrão" (criado automaticamente)

---

### 5. Não Excluir Grupo com Usuários

**Regra**: Não é permitido excluir um grupo que tenha usuários associados.

**Validação:**
```typescript
const userCount = await prisma.user.count({
  where: { groupId: group.id, tenantId: group.tenantId },
});

if (userCount > 0) {
  throw new BadRequestException(
    'Não é possível excluir grupo com usuários associados. Remova os usuários primeiro.'
  );
}
```

**Alternativa**: Remover todos os usuários do grupo antes de excluir, ou implementar remoção automática.

---

### 6. Validação de Permissões

**Regra**: Todas as permissões devem seguir o formato `"module:action"` e usar módulos e ações válidos.

**Módulos Válidos:**
- clients, processes, financial, crm, petitions
- calendar, ged, risk, summary, evidence
- radar, risk-classification, attendance-ia, settings

**Ações Válidas:**
- view, create, edit, delete

**Validação:**
```typescript
function validatePermission(permission: string): boolean {
  const [module, action] = permission.split(':');
  
  const validModules = [
    'clients', 'processes', 'financial', 'crm', 'petitions',
    'calendar', 'ged', 'risk', 'summary', 'evidence',
    'radar', 'risk-classification', 'attendance-ia', 'settings'
  ];
  
  const validActions = ['view', 'create', 'edit', 'delete'];
  
  return validModules.includes(module) && validActions.includes(action);
}
```

---

### 7. Validação de Senha

**Regra**: Senhas devem atender aos seguintes critérios:
- Mínimo 8 caracteres
- Pelo menos 1 letra maiúscula
- Pelo menos 1 número

**Validação:**
```typescript
function validatePassword(password: string): boolean {
  if (password.length < 8) return false;
  if (!/[A-Z]/.test(password)) return false;
  if (!/[0-9]/.test(password)) return false;
  return true;
}
```

**Aplicação**: Ao criar usuário, ao redefinir senha.

---

### 8. Não Pode Desativar a Si Mesmo

**Regra**: Um usuário não pode desativar sua própria conta.

**Validação:**
```typescript
if (userId === currentUser.id) {
  throw new BadRequestException('Você não pode desativar sua própria conta');
}
```

---

## Casos Especiais

### GLOBAL_ADMIN

**Características:**
- Ignora filtros de `tenantId` em todas as queries
- Pode acessar e gerenciar usuários de todos os tenants
- Não precisa de permissões específicas para operações de usuários
- Pode criar e aprovar tenants
- Operações são auditadas obrigatoriamente

**Implementação:**
```typescript
const where: any = {};

// GLOBAL_ADMIN não filtra por tenantId
if (currentUser.role !== 'GLOBAL_ADMIN') {
  where.tenantId = currentUser.tenantId;
}
```

---

### TENANT_ADMIN

**Características:**
- Acesso completo dentro do seu tenant
- Pode gerenciar todos os usuários do tenant
- Não precisa de permissões específicas
- Não pode acessar outros tenants
- Filtro automático por `tenantId`

**Implementação:**
```typescript
// Sempre filtrar por tenantId
const where: any = {
  tenantId: currentUser.tenantId,
};
```

---

### Permissões Individuais vs Grupo

**Regra**: Um usuário pode ter permissões individuais que sobrescrevem as do grupo, mas isso não remove o usuário do grupo.

**Exemplo:**
- Usuário está no grupo "Advogados" que tem `clients:delete = false`
- Usuário tem permissão individual `clients:delete = true`
- **Resultado**: Usuário pode excluir clientes (permissão individual sobrescreve)

**Nota**: Se a permissão individual não for definida, usa-se a permissão do grupo ou do role.

---

### Múltiplos Grupos (Futuro)

**Estado Atual**: Um usuário pode estar em apenas um grupo (`groupId` no User).

**Futuro**: Se o sistema permitir múltiplos grupos, será necessário:
- Criar tabela de relacionamento `UserGroup` (many-to-many)
- Calcular permissões como união de todos os grupos
- Resolver conflitos quando grupos têm permissões conflitantes

**Regra de Conflito (futuro)**: Se um grupo permite e outro nega, a permissão individual do usuário decide. Se não houver permissão individual, usar a mais permissiva (OR lógico).

---

## Auditoria

### Operações que Devem Ser Auditadas

1. Criação de usuário
2. Atualização de usuário (especialmente role e permissões)
3. Desativação de usuário
4. Criação de grupo
5. Atualização de permissões de grupo
6. Exclusão de grupo
7. Atribuição de usuário a grupo

### Dados de Auditoria

Cada operação deve registrar:
- `userId`: ID do usuário que realizou a ação
- `action`: Tipo de ação (CREATE_USER, UPDATE_USER, etc.)
- `targetId`: ID do recurso afetado (usuário, grupo)
- `targetType`: Tipo do recurso (USER, GROUP)
- `changes`: Objeto com campos alterados (antes/depois)
- `timestamp`: Data e hora da operação
- `ipAddress`: IP de origem (opcional)
- `userAgent`: User agent (opcional)

---

## Performance

### Cache de Permissões

**Regra**: Permissões efetivas devem ser cacheadas para evitar recálculo constante.

**Estratégia:**
- Cache por 1 hora (ou até próxima alteração)
- Invalidar cache quando:
  - Permissões do usuário são alteradas
  - Permissões do grupo são alteradas
  - Usuário é movido para outro grupo
  - Role do usuário é alterado

**Chave de Cache:**
```
user:{userId}:permissions
group:{groupId}:permissions
```

---

## Segurança

### Hash de Senha

**Regra**: Senhas devem ser hasheadas com bcrypt (cost 10 ou superior).

**Implementação:**
```typescript
import * as bcrypt from 'bcrypt';

const hashedPassword = await bcrypt.hash(password, 10);
```

### Validação de Token

**Regra**: Todas as rotas devem validar o token JWT e extrair:
- `userId`: ID do usuário
- `tenantId`: ID do tenant
- `role`: Role do usuário

### Rate Limiting

**Recomendação**: Implementar rate limiting para:
- Criação de usuários (máx 10 por minuto)
- Atualização de permissões (máx 20 por minuto)
- Listagem de usuários (máx 100 por minuto)

---

## Migração de Dados

### Migração de Permissões Legadas

Se houver permissões nos campos booleanos do User (`can_create_clients`, etc.), criar script de migração:

```typescript
// Migrar permissões booleanas para UserPermission
async migrateLegacyPermissions() {
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { can_create_clients: true },
        { can_create_processes: true },
        { can_view_financial: true },
        { can_manage_team: true },
        { can_manage_settings: true },
      ],
    },
  });

  for (const user of users) {
    const permissions: any[] = [];

    if (user.can_create_clients) {
      permissions.push({ module: 'clients', action: 'create' });
    }
    if (user.can_create_processes) {
      permissions.push({ module: 'processes', action: 'create' });
    }
    if (user.can_view_financial) {
      permissions.push({ module: 'financial', action: 'view' });
    }
    // ... outras permissões

    if (permissions.length > 0) {
      await prisma.userPermission.createMany({
        data: permissions.map((p) => ({
          userId: user.id,
          tenantId: user.tenantId,
          module: p.module,
          action: p.action,
        })),
      });
    }
  }
}
```
