# API - Usuários e Permissões

## Visão Geral

Este documento especifica todas as APIs necessárias para o módulo de gerenciamento de usuários e permissões do sistema LegisPro.

**Base URL**: `/api`

**Autenticação**: Todas as rotas requerem autenticação via Bearer Token (JWT), exceto quando indicado.

**Multi-tenancy**: Todas as rotas devem filtrar por `tenantId` do usuário autenticado, exceto para `GLOBAL_ADMIN`.

---

## Endpoints de Usuários

### 1. Listar Usuários

**GET** `/api/users`

Lista todos os usuários do tenant com filtros opcionais.

**Query Parameters:**
- `role` (opcional): Filtrar por role (admin, TENANT_ADMIN, lawyer, assistant, intern, client)
- `groupId` (opcional): Filtrar por grupo
- `is_active` (opcional): Filtrar por status (true/false)
- `search` (opcional): Buscar por nome ou email
- `page` (opcional): Número da página (padrão: 1)
- `limit` (opcional): Itens por página (padrão: 20)

**Permissões Necessárias:**
- `users:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
{
  "users": [
    {
      "id": 1,
      "name": "João Silva",
      "email": "joao@example.com",
      "role": "lawyer",
      "groupId": 2,
      "group": {
        "id": 2,
        "name": "Advogados Sênior"
      },
      "oab_number": "12345",
      "phone": "(11) 99999-9999",
      "is_active": true,
      "can_create_clients": true,
      "can_create_processes": true,
      "can_view_financial": false,
      "can_manage_team": false,
      "can_manage_settings": false,
      "created_at": "2024-01-01T00:00:00Z",
      "updated_at": "2024-01-01T00:00:00Z"
    }
  ],
  "total": 50,
  "page": 1,
  "limit": 20
}
```

**Response 403:**
```json
{
  "message": "Você não tem permissão para visualizar usuários"
}
```

---

### 2. Buscar Usuário por ID

**GET** `/api/users/:id`

Retorna os detalhes completos de um usuário específico.

**Permissões Necessárias:**
- `users:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`
- Usuário pode ver seus próprios dados

**Response 200:**
```json
{
  "id": 1,
  "name": "João Silva",
  "email": "joao@example.com",
  "role": "lawyer",
  "groupId": 2,
  "group": {
    "id": 2,
    "name": "Advogados Sênior",
    "permissions": [
      {
        "id": 1,
        "permission": "clients:view"
      }
    ]
  },
  "oab_number": "12345",
  "phone": "(11) 99999-9999",
  "is_active": true,
  "individualPermissions": [
    {
      "id": 1,
      "userId": 1,
      "module": "processes",
      "action": "delete"
    }
  ],
  "created_at": "2024-01-01T00:00:00Z",
  "updated_at": "2024-01-01T00:00:00Z"
}
```

**Response 404:**
```json
{
  "message": "Usuário não encontrado"
}
```

---

### 3. Criar Usuário

**POST** `/api/users`

Cria um novo usuário no tenant.

**Permissões Necessárias:**
- `users:create` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Maria Santos",
  "email": "maria@example.com",
  "password": "SenhaSegura123",
  "role": "lawyer",
  "groupId": 2,
  "oab_number": "67890",
  "phone": "(11) 88888-8888",
  "cellphone": "(11) 77777-7777",
  "whatsapp": "(11) 77777-7777",
  "is_active": true
}
```

**Validações:**
- Email deve ser único no tenant
- Senha deve ter mínimo 8 caracteres, 1 maiúscula e 1 número
- Role deve ser válido
- Se `groupId` for fornecido, grupo deve existir no tenant

**Response 201:**
```json
{
  "id": 2,
  "name": "Maria Santos",
  "email": "maria@example.com",
  "role": "lawyer",
  "groupId": 2,
  "is_active": true,
  "created_at": "2024-01-02T00:00:00Z"
}
```

**Response 400:**
```json
{
  "message": "Email já está em uso neste tenant"
}
```

---

### 4. Atualizar Usuário

**PUT** `/api/users/:id`

Atualiza os dados de um usuário existente.

**Permissões Necessárias:**
- `users:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`
- Usuário pode atualizar seus próprios dados (campos limitados)

**Request Body:**
```json
{
  "name": "Maria Santos Silva",
  "phone": "(11) 99999-9999",
  "role": "lawyer",
  "groupId": 3,
  "is_active": true
}
```

**Validações:**
- Não pode alterar email (requer endpoint específico)
- Não pode desativar o último ADMIN do tenant
- Se `groupId` for fornecido, grupo deve existir no tenant

**Response 200:**
```json
{
  "id": 2,
  "name": "Maria Santos Silva",
  "email": "maria@example.com",
  "role": "lawyer",
  "groupId": 3,
  "updated_at": "2024-01-03T00:00:00Z"
}
```

---

### 5. Desativar Usuário

**DELETE** `/api/users/:id`

Desativa um usuário (soft delete - marca `is_active = false`).

**Permissões Necessárias:**
- `users:delete` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Validações:**
- Não pode desativar o último ADMIN do tenant
- Não pode desativar a si mesmo

**Response 204:** (No Content)

**Response 400:**
```json
{
  "message": "Não é possível desativar o último administrador do tenant"
}
```

---

### 6. Atualizar Permissões Individuais

**PUT** `/api/users/:id/permissions`

Atualiza as permissões individuais de um usuário (override).

**Permissões Necessárias:**
- `users:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "permissions": [
    {
      "userId": 1,
      "module": "clients",
      "action": "view"
    },
    {
      "userId": 1,
      "module": "clients",
      "action": "create"
    },
    {
      "userId": 1,
      "module": "processes",
      "action": "delete"
    }
  ]
}
```

**Validações:**
- Módulo deve ser válido
- Action deve ser válida (view, create, edit, delete)

**Response 200:**
```json
{
  "message": "Permissões atualizadas com sucesso"
}
```

---

### 7. Atualizar Role do Usuário

**PUT** `/api/users/:id/role`

Atualiza o role de um usuário.

**Permissões Necessárias:**
- `users:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "role": "admin"
}
```

**Validações:**
- Role deve ser válido
- Não pode alterar role de GLOBAL_ADMIN (apenas outro GLOBAL_ADMIN)
- Não pode remover o último ADMIN do tenant

**Response 200:**
```json
{
  "id": 1,
  "role": "admin",
  "updated_at": "2024-01-03T00:00:00Z"
}
```

---

### 8. Atribuir/Remover Usuário de Grupo

**PUT** `/api/users/:id/group`

Atribui ou remove um usuário de um grupo.

**Permissões Necessárias:**
- `users:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "groupId": 2
}
```

Ou para remover:
```json
{
  "groupId": null
}
```

**Validações:**
- Se `groupId` for fornecido, grupo deve existir no tenant

**Response 200:**
```json
{
  "id": 1,
  "groupId": 2,
  "updated_at": "2024-01-03T00:00:00Z"
}
```

---

## Endpoints de Grupos

### 1. Listar Grupos

**GET** `/api/groups`

Lista todos os grupos do tenant.

**Query Parameters:**
- `search` (opcional): Buscar por nome
- `includeSystem` (opcional): Incluir grupos do sistema (padrão: false)

**Permissões Necessárias:**
- `users:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
[
  {
    "id": 1,
    "name": "Advogados Sênior",
    "isSystem": false,
    "tenantId": 1,
    "users": [
      {
        "id": 1,
        "name": "João Silva",
        "email": "joao@example.com"
      }
    ],
    "permissions": [
      {
        "id": 1,
        "permission": "clients:view"
      }
    ],
    "createdAt": "2024-01-01T00:00:00Z",
    "updatedAt": "2024-01-01T00:00:00Z"
  }
]
```

---

### 2. Buscar Grupo por ID

**GET** `/api/groups/:id`

Retorna os detalhes completos de um grupo.

**Permissões Necessárias:**
- `users:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
{
  "id": 1,
  "name": "Advogados Sênior",
  "isSystem": false,
  "tenantId": 1,
  "users": [
    {
      "id": 1,
      "name": "João Silva",
      "email": "joao@example.com",
      "role": "lawyer"
    }
  ],
  "permissions": [
    {
      "id": 1,
      "groupId": 1,
      "permission": "clients:view",
      "createdAt": "2024-01-01T00:00:00Z"
    },
    {
      "id": 2,
      "groupId": 1,
      "permission": "clients:create",
      "createdAt": "2024-01-01T00:00:00Z"
    }
  ],
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
}
```

---

### 3. Criar Grupo

**POST** `/api/groups`

Cria um novo grupo no tenant.

**Permissões Necessárias:**
- `users:create` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Advogados Júnior"
}
```

**Validações:**
- Nome deve ser único no tenant
- Nome não pode estar vazio

**Response 201:**
```json
{
  "id": 2,
  "name": "Advogados Júnior",
  "isSystem": false,
  "tenantId": 1,
  "createdAt": "2024-01-02T00:00:00Z",
  "updatedAt": "2024-01-02T00:00:00Z"
}
```

---

### 4. Atualizar Grupo

**PUT** `/api/groups/:id`

Atualiza os dados de um grupo.

**Permissões Necessárias:**
- `users:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Advogados Pleno"
}
```

**Validações:**
- Não pode atualizar grupos do sistema (`isSystem = true`)
- Nome deve ser único no tenant

**Response 200:**
```json
{
  "id": 2,
  "name": "Advogados Pleno",
  "updatedAt": "2024-01-03T00:00:00Z"
}
```

---

### 5. Excluir Grupo

**DELETE** `/api/groups/:id`

Exclui um grupo do tenant.

**Permissões Necessárias:**
- `users:delete` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Validações:**
- Não pode excluir grupos do sistema
- Não pode excluir grupo se houver usuários associados (ou remover associações primeiro)

**Response 204:** (No Content)

**Response 400:**
```json
{
  "message": "Não é possível excluir grupo do sistema"
}
```

---

### 6. Listar Usuários do Grupo

**GET** `/api/groups/:id/users`

Lista todos os usuários de um grupo.

**Permissões Necessárias:**
- `users:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
[
  {
    "id": 1,
    "name": "João Silva",
    "email": "joao@example.com",
    "role": "lawyer",
    "is_active": true
  }
]
```

---

### 7. Adicionar Usuário ao Grupo

**POST** `/api/groups/:id/users`

Adiciona um usuário a um grupo.

**Permissões Necessárias:**
- `users:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "userId": 1
}
```

**Validações:**
- Usuário deve existir no tenant
- Usuário não pode estar em outro grupo (se sistema não permitir múltiplos grupos)

**Response 200:**
```json
{
  "message": "Usuário adicionado ao grupo com sucesso"
}
```

---

### 8. Remover Usuário do Grupo

**DELETE** `/api/groups/:id/users/:userId`

Remove um usuário de um grupo.

**Permissões Necessárias:**
- `users:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 204:** (No Content)

---

### 9. Atualizar Permissões do Grupo

**PUT** `/api/groups/:id/permissions`

Atualiza as permissões de um grupo.

**Permissões Necessárias:**
- `users:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "permissions": [
    {
      "groupId": 1,
      "permission": "clients:view"
    },
    {
      "groupId": 1,
      "permission": "clients:create"
    },
    {
      "groupId": 1,
      "permission": "processes:view"
    }
  ]
}
```

**Validações:**
- Formato de permissão: `"module:action"`
- Módulo e action devem ser válidos
- Não pode atualizar permissões de grupos do sistema

**Response 200:**
```json
{
  "message": "Permissões do grupo atualizadas com sucesso"
}
```

---

## Endpoints de Permissões

### 1. Listar Módulos Disponíveis

**GET** `/api/permissions/modules`

Retorna lista de todos os módulos disponíveis no sistema.

**Permissões Necessárias:**
- Autenticação básica

**Response 200:**
```json
[
  {
    "name": "clients",
    "label": "Clientes",
    "actions": ["view", "create", "edit", "delete"]
  },
  {
    "name": "processes",
    "label": "Processos",
    "actions": ["view", "create", "edit", "delete"]
  }
]
```

---

### 2. Permissões Efetivas do Usuário

**GET** `/api/permissions/user/:id`

Retorna as permissões efetivas de um usuário, calculadas a partir de:
1. Permissões padrão do role
2. Permissões do grupo (se houver)
3. Permissões individuais (override)

**Permissões Necessárias:**
- `users:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`
- Usuário pode ver suas próprias permissões

**Response 200:**
```json
{
  "effective": [
    {
      "module": "clients",
      "moduleLabel": "Clientes",
      "permissions": {
        "view": true,
        "create": true,
        "edit": true,
        "delete": false
      }
    }
  ],
  "fromRole": [
    {
      "module": "clients",
      "moduleLabel": "Clientes",
      "permissions": {
        "view": true,
        "create": true,
        "edit": true,
        "delete": false
      }
    }
  ],
  "fromGroup": [
    {
      "module": "processes",
      "moduleLabel": "Processos",
      "permissions": {
        "view": true,
        "create": false,
        "edit": false,
        "delete": false
      }
    }
  ],
  "individual": [
    {
      "module": "clients",
      "moduleLabel": "Clientes",
      "permissions": {
        "view": true,
        "create": true,
        "edit": true,
        "delete": true
      }
    }
  ]
}
```

---

### 3. Permissões do Grupo

**GET** `/api/permissions/group/:id`

Retorna as permissões de um grupo no formato de matriz.

**Permissões Necessárias:**
- `users:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
[
  {
    "module": "clients",
    "moduleLabel": "Clientes",
    "permissions": {
      "view": true,
      "create": true,
      "edit": false,
      "delete": false
    }
  }
]
```

---

## Códigos de Erro

### 400 Bad Request
- Dados inválidos na requisição
- Validações de negócio falharam

### 401 Unauthorized
- Token ausente ou inválido

### 403 Forbidden
- Usuário não tem permissão para a operação

### 404 Not Found
- Recurso não encontrado

### 409 Conflict
- Conflito (ex: email já existe)

### 500 Internal Server Error
- Erro interno do servidor

---

## Notas de Implementação

1. **Multi-tenancy**: Todas as queries devem incluir filtro por `tenantId` do usuário autenticado, exceto para `GLOBAL_ADMIN`.

2. **Permissões Efetivas**: O cálculo deve seguir a hierarquia:
   - Base: Permissões padrão do role
   - Override 1: Permissões do grupo (se usuário estiver em grupo)
   - Override 2: Permissões individuais do usuário

3. **Validações de Negócio**:
   - Não pode desativar/excluir o último ADMIN do tenant
   - Grupos do sistema não podem ser modificados
   - Email deve ser único por tenant

4. **Performance**:
   - Implementar paginação em listagens
   - Cache de permissões calculadas (opcional)
   - Índices no banco: `tenantId`, `groupId`, `email + tenantId`
