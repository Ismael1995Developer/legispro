# Integração com Banco de Dados - Usuários e Permissões

## Visão Geral

Este documento descreve a estrutura de dados, queries Prisma e estratégias de integração necessárias para implementar o módulo de usuários e permissões no backend.

---

## Estrutura de Dados (Prisma Schema)

### Model User

```prisma
model User {
  id              Int       @id @default(autoincrement())
  name            String
  email           String
  password        String
  role            String    @default("lawyer")
  tenantId        Int
  tenant          Tenant    @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  groupId         Int?
  group           Group?    @relation(fields: [groupId], references: [id])
  
  // Campos de permissão (legados - manter para compatibilidade)
  can_create_clients   Boolean @default(false)
  can_create_processes Boolean @default(false)
  can_view_financial   Boolean @default(false)
  can_manage_team      Boolean @default(false)
  can_manage_settings  Boolean @default(false)
  
  is_active  Boolean   @default(true)
  created_at DateTime @default(now())
  updated_at DateTime @updatedAt

  @@unique([email, tenantId])
  @@index([tenantId])
  @@index([groupId])
}
```

### Model Group

```prisma
model Group {
  id        Int      @id @default(autoincrement())
  name      String
  isSystem  Boolean  @default(false)
  tenantId  Int
  tenant    Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  users           User[]           @relation
  groupPermissions GroupPermission[] @relation

  @@index([tenantId])
  @@unique([name, tenantId]) // Nome único por tenant
}
```

### Model GroupPermission

```prisma
model GroupPermission {
  id         Int      @id @default(autoincrement())
  tenantId   Int
  groupId    Int
  group      Group    @relation(fields: [groupId], references: [id], onDelete: Cascade)
  permission String   // Formato: "module:action" (ex: "clients:view")
  createdAt  DateTime @default(now())

  @@unique([tenantId, groupId, permission])
  @@index([tenantId])
  @@index([groupId])
}
```

### Model UserPermission (Novo - Criar)

```prisma
model UserPermission {
  id         Int      @id @default(autoincrement())
  tenantId   Int
  userId     Int
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  module     String   // Nome do módulo (ex: "clients")
  action     String   // Ação (ex: "view", "create", "edit", "delete")
  createdAt  DateTime @default(now())

  @@unique([tenantId, userId, module, action])
  @@index([tenantId])
  @@index([userId])
}
```

**Nota**: O modelo `UserPermission` precisa ser adicionado ao schema Prisma e uma migration deve ser criada.

---

## Queries Prisma Necessárias

### 1. Listar Usuários com Filtros

```typescript
async listUsers(filters: UserFilters, tenantId: number, currentUserRole: string) {
  const where: any = {
    tenantId: currentUserRole === 'GLOBAL_ADMIN' ? undefined : tenantId,
  };

  if (filters.role) {
    where.role = filters.role;
  }

  if (filters.groupId) {
    where.groupId = filters.groupId;
  }

  if (filters.is_active !== undefined) {
    where.is_active = filters.is_active;
  }

  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search, mode: 'insensitive' } },
      { email: { contains: filters.search, mode: 'insensitive' } },
    ];
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      include: {
        group: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      skip: (filters.page - 1) * (filters.limit || 20),
      take: filters.limit || 20,
      orderBy: { name: 'asc' },
    }),
    prisma.user.count({ where }),
  ]);

  return { users, total, page: filters.page || 1, limit: filters.limit || 20 };
}
```

### 2. Buscar Usuário com Permissões

```typescript
async getUserWithPermissions(userId: number, tenantId: number) {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      tenantId,
    },
    include: {
      group: {
        include: {
          groupPermissions: true,
        },
      },
    },
  });

  if (!user) {
    throw new NotFoundException('Usuário não encontrado');
  }

  // Buscar permissões individuais
  const individualPermissions = await prisma.userPermission.findMany({
    where: {
      userId: user.id,
      tenantId,
    },
  });

  return {
    ...user,
    individualPermissions,
  };
}
```

### 3. Criar Usuário

```typescript
async createUser(data: CreateUserDto, tenantId: number) {
  // Verificar se email já existe no tenant
  const existing = await prisma.user.findUnique({
    where: {
      email_tenantId: {
        email: data.email,
        tenantId,
      },
    },
  });

  if (existing) {
    throw new ConflictException('Email já está em uso neste tenant');
  }

  // Hash da senha
  const hashedPassword = await bcrypt.hash(data.password, 10);

  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      password: hashedPassword,
      role: data.role,
      groupId: data.groupId,
      tenantId,
      oab_number: data.oab_number,
      phone: data.phone,
      is_active: data.is_active ?? true,
    },
    include: {
      group: true,
    },
  });

  return user;
}
```

### 4. Atualizar Permissões Individuais do Usuário

```typescript
async updateUserPermissions(userId: number, permissions: UserPermissionDto[], tenantId: number) {
  // Validar que usuário existe e pertence ao tenant
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId },
  });

  if (!user) {
    throw new NotFoundException('Usuário não encontrado');
  }

  // Deletar permissões existentes
  await prisma.userPermission.deleteMany({
    where: {
      userId,
      tenantId,
    },
  });

  // Criar novas permissões
  if (permissions.length > 0) {
    await prisma.userPermission.createMany({
      data: permissions.map((p) => ({
        userId,
        tenantId,
        module: p.module,
        action: p.action,
      })),
    });
  }

  return { message: 'Permissões atualizadas com sucesso' };
}
```

### 5. Listar Grupos

```typescript
async listGroups(filters: GroupFilters, tenantId: number) {
  const where: any = {
    tenantId,
  };

  if (filters.search) {
    where.name = { contains: filters.search, mode: 'insensitive' };
  }

  if (filters.includeSystem === false) {
    where.isSystem = false;
  }

  const groups = await prisma.group.findMany({
    where,
    include: {
      users: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      groupPermissions: true,
    },
    orderBy: { name: 'asc' },
  });

  return groups;
}
```

### 6. Criar Grupo

```typescript
async createGroup(data: CreateGroupDto, tenantId: number) {
  // Verificar se nome já existe no tenant
  const existing = await prisma.group.findFirst({
    where: {
      name: data.name,
      tenantId,
    },
  });

  if (existing) {
    throw new ConflictException('Nome do grupo já está em uso neste tenant');
  }

  const group = await prisma.group.create({
    data: {
      name: data.name,
      isSystem: false,
      tenantId,
    },
  });

  return group;
}
```

### 7. Atualizar Permissões do Grupo

```typescript
async updateGroupPermissions(
  groupId: number,
  permissions: GroupPermissionDto[],
  tenantId: number
) {
  // Validar que grupo existe e pertence ao tenant
  const group = await prisma.group.findFirst({
    where: { id: groupId, tenantId },
  });

  if (!group) {
    throw new NotFoundException('Grupo não encontrado');
  }

  if (group.isSystem) {
    throw new ForbiddenException('Não é possível atualizar permissões de grupo do sistema');
  }

  // Deletar permissões existentes
  await prisma.groupPermission.deleteMany({
    where: {
      groupId,
      tenantId,
    },
  });

  // Criar novas permissões
  if (permissions.length > 0) {
    await prisma.groupPermission.createMany({
      data: permissions.map((p) => ({
        groupId,
        tenantId,
        permission: p.permission, // Formato: "module:action"
      })),
    });
  }

  return { message: 'Permissões do grupo atualizadas com sucesso' };
}
```

### 8. Adicionar Usuário ao Grupo

```typescript
async addUserToGroup(groupId: number, userId: number, tenantId: number) {
  // Validar que grupo e usuário existem e pertencem ao tenant
  const [group, user] = await Promise.all([
    prisma.group.findFirst({ where: { id: groupId, tenantId } }),
    prisma.user.findFirst({ where: { id: userId, tenantId } }),
  ]);

  if (!group) {
    throw new NotFoundException('Grupo não encontrado');
  }

  if (!user) {
    throw new NotFoundException('Usuário não encontrado');
  }

  // Atualizar usuário
  await prisma.user.update({
    where: { id: userId },
    data: { groupId },
  });

  return { message: 'Usuário adicionado ao grupo com sucesso' };
}
```

### 9. Remover Usuário do Grupo

```typescript
async removeUserFromGroup(groupId: number, userId: number, tenantId: number) {
  // Validar que usuário está no grupo
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      groupId,
      tenantId,
    },
  });

  if (!user) {
    throw new NotFoundException('Usuário não está neste grupo');
  }

  await prisma.user.update({
    where: { id: userId },
    data: { groupId: null },
  });

  return { message: 'Usuário removido do grupo com sucesso' };
}
```

---

## Cálculo de Permissões Efetivas

### Função para Calcular Permissões Efetivas

```typescript
async calculateEffectivePermissions(userId: number, tenantId: number) {
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    include: {
      group: {
        include: {
          groupPermissions: true,
        },
      },
    },
  });

  if (!user) {
    throw new NotFoundException('Usuário não encontrado');
  }

  // 1. Obter permissões padrão do role
  const rolePermissions = getDefaultRolePermissions(user.role);

  // 2. Obter permissões do grupo (se houver)
  const groupPermissions = user.group?.groupPermissions || [];

  // 3. Obter permissões individuais
  const individualPermissions = await prisma.userPermission.findMany({
    where: { userId, tenantId },
  });

  // 4. Calcular permissões efetivas
  const modules = getAllModules(); // Lista de todos os módulos do sistema
  const effective: PermissionMatrix[] = [];

  for (const module of modules) {
    const effectivePerms = {
      view: false,
      create: false,
      edit: false,
      delete: false,
    };

    // Base: Permissões do role
    const rolePerms = rolePermissions.filter((p) => p.module === module.name);
    rolePerms.forEach((p) => {
      effectivePerms[p.action] = true;
    });

    // Override 1: Permissões do grupo
    groupPermissions.forEach((gp) => {
      const [mod, action] = gp.permission.split(':');
      if (mod === module.name && ['view', 'create', 'edit', 'delete'].includes(action)) {
        effectivePerms[action as keyof typeof effectivePerms] = true;
      }
    });

    // Override 2: Permissões individuais
    individualPermissions.forEach((ip) => {
      if (ip.module === module.name && ['view', 'create', 'edit', 'delete'].includes(ip.action)) {
        effectivePerms[ip.action as keyof typeof effectivePerms] = true;
      }
    });

    effective.push({
      module: module.name,
      moduleLabel: module.label,
      permissions: effectivePerms,
    });
  }

  // Converter para formatos de resposta
  const fromRole = convertToMatrix(rolePermissions, modules);
  const fromGroup = convertGroupPermissionsToMatrix(groupPermissions, modules);
  const individual = convertToMatrix(individualPermissions, modules);

  return {
    effective,
    fromRole,
    fromGroup,
    individual,
  };
}

// Função auxiliar para converter permissões para matriz
function convertToMatrix(
  permissions: Array<{ module: string; action: string }>,
  modules: ModuleInfo[]
): PermissionMatrix[] {
  return modules.map((module) => {
    const modulePerms = permissions.filter((p) => p.module === module.name);
    return {
      module: module.name,
      moduleLabel: module.label,
      permissions: {
        view: modulePerms.some((p) => p.action === 'view'),
        create: modulePerms.some((p) => p.action === 'create'),
        edit: modulePerms.some((p) => p.action === 'edit'),
        delete: modulePerms.some((p) => p.action === 'delete'),
      },
    };
  });
}

// Função auxiliar para converter permissões de grupo para matriz
function convertGroupPermissionsToMatrix(
  groupPermissions: GroupPermission[],
  modules: ModuleInfo[]
): PermissionMatrix[] {
  return modules.map((module) => {
    const modulePerms = groupPermissions
      .map((gp) => {
        const [mod, action] = gp.permission.split(':');
        return { module: mod, action };
      })
      .filter((p) => p.module === module.name);

    return {
      module: module.name,
      moduleLabel: module.label,
      permissions: {
        view: modulePerms.some((p) => p.action === 'view'),
        create: modulePerms.some((p) => p.action === 'create'),
        edit: modulePerms.some((p) => p.action === 'edit'),
        delete: modulePerms.some((p) => p.action === 'delete'),
      },
    };
  });
}
```

---

## Estratégia de Índices

### Índices Recomendados

```prisma
// No modelo User
@@index([tenantId])
@@index([groupId])
@@index([email, tenantId]) // Já existe como unique

// No modelo Group
@@index([tenantId])
@@index([name, tenantId]) // Já existe como unique

// No modelo GroupPermission
@@index([tenantId])
@@index([groupId])
@@index([tenantId, groupId, permission]) // Já existe como unique

// No modelo UserPermission (novo)
@@index([tenantId])
@@index([userId])
@@index([tenantId, userId, module, action]) // Já existe como unique
```

---

## Validações de Negócio

### 1. Não Desativar Último ADMIN

```typescript
async validateCanDeactivateUser(userId: number, tenantId: number) {
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId },
  });

  if (!user) {
    throw new NotFoundException('Usuário não encontrado');
  }

  // Verificar se é ADMIN ou TENANT_ADMIN
  if (user.role === 'admin' || user.role === 'TENANT_ADMIN') {
    // Contar quantos ADMINS ativos existem no tenant
    const adminCount = await prisma.user.count({
      where: {
        tenantId,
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
}
```

### 2. Não Excluir Grupo do Sistema

```typescript
async validateCanDeleteGroup(groupId: number, tenantId: number) {
  const group = await prisma.group.findFirst({
    where: { id: groupId, tenantId },
  });

  if (!group) {
    throw new NotFoundException('Grupo não encontrado');
  }

  if (group.isSystem) {
    throw new ForbiddenException('Não é possível excluir grupo do sistema');
  }

  // Verificar se há usuários no grupo
  const userCount = await prisma.user.count({
    where: { groupId, tenantId },
  });

  if (userCount > 0) {
    throw new BadRequestException(
      'Não é possível excluir grupo com usuários associados. Remova os usuários primeiro.'
    );
  }
}
```

### 3. Validar Permissões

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

## Multi-tenancy

### Filtro Automático por Tenant

```typescript
// Middleware ou decorator para aplicar filtro de tenant
function applyTenantFilter(where: any, currentUser: { tenantId: number; role: string }) {
  // GLOBAL_ADMIN pode ver todos os tenants
  if (currentUser.role !== 'GLOBAL_ADMIN') {
    where.tenantId = currentUser.tenantId;
  }
  return where;
}
```

---

## Performance e Otimizações

### 1. Cache de Permissões

```typescript
// Usar cache Redis para permissões calculadas
async getCachedPermissions(userId: number): Promise<PermissionMatrix[] | null> {
  const cacheKey = `user:${userId}:permissions`;
  const cached = await redis.get(cacheKey);
  return cached ? JSON.parse(cached) : null;
}

async setCachedPermissions(userId: number, permissions: PermissionMatrix[]): Promise<void> {
  const cacheKey = `user:${userId}:permissions`;
  await redis.setex(cacheKey, 3600, JSON.stringify(permissions)); // Cache por 1 hora
}
```

### 2. Paginação Eficiente

```typescript
// Usar cursor-based pagination para grandes volumes
async listUsersCursor(cursor: number | null, limit: number, tenantId: number) {
  return prisma.user.findMany({
    where: {
      tenantId,
      ...(cursor ? { id: { gt: cursor } } : {}),
    },
    take: limit,
    orderBy: { id: 'asc' },
  });
}
```

---

## Migration Necessária

### Adicionar Model UserPermission

```prisma
// Adicionar ao schema.prisma
model UserPermission {
  id         Int      @id @default(autoincrement())
  tenantId   Int
  userId     Int
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  module     String
  action     String
  createdAt  DateTime @default(now())

  @@unique([tenantId, userId, module, action])
  @@index([tenantId])
  @@index([userId])
  @@map("user_permissions")
}
```

E adicionar relação no User:
```prisma
model User {
  // ... campos existentes
  individualPermissions UserPermission[] @relation
}
```

**Comando de migration:**
```bash
npx prisma migrate dev --name add_user_permissions
```
