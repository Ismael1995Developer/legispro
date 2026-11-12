# API - Checklists por Ação

## Visão Geral

Este documento especifica todas as APIs necessárias para o módulo de checklists por ação do sistema LegisPro.

**Base URL**: `/api`

**Autenticação**: Todas as rotas requerem autenticação via Bearer Token (JWT).

**Multi-tenancy**: Todas as rotas devem filtrar por `tenantId` do usuário autenticado, exceto para `GLOBAL_ADMIN`.

---

## Endpoints

### 1. Listar Checklists

**GET** `/api/checklists`

Lista todos os checklists do tenant.

**Query Parameters:**
- `action_type` (opcional): Filtrar por tipo de ação
- `is_active` (opcional): Filtrar por status (true/false)

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
[
  {
    "id": 1,
    "name": "Checklist Trabalhista",
    "actionType": "Trabalhista",
    "items": [
      {
        "id": "item1",
        "title": "Revisar documentos",
        "description": "Verificar todos os documentos do processo",
        "isRequired": true,
        "order": 0,
        "defaultDeadline": 7,
        "subtasks": []
      }
    ],
    "isActive": true,
    "tenantId": 1,
    "createdAt": "2024-01-01T00:00:00Z",
    "updatedAt": "2024-01-01T00:00:00Z"
  }
]
```

---

### 2. Buscar Checklist por ID

**GET** `/api/checklists/:id`

Retorna os detalhes completos de um checklist.

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
{
  "id": 1,
  "name": "Checklist Trabalhista",
  "actionType": "Trabalhista",
  "items": [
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
        }
      ]
    }
  ],
  "isActive": true,
  "tenantId": 1,
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
}
```

---

### 3. Criar Checklist

**POST** `/api/checklists`

Cria um novo checklist.

**Permissões Necessárias:**
- `settings:create` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Checklist Civil",
  "actionType": "Civil",
  "items": [
    {
      "title": "Analisar documentos",
      "description": "Analisar todos os documentos do caso",
      "isRequired": true,
      "order": 0,
      "defaultDeadline": 5,
      "subtasks": []
    },
    {
      "title": "Preparar petição",
      "isRequired": true,
      "order": 1,
      "subtasks": [
        {
          "title": "Redigir petição inicial",
          "isRequired": true,
          "order": 0
        }
      ]
    }
  ],
  "isActive": true
}
```

**Validações:**
- Nome é obrigatório
- Tipo de ação é obrigatório
- Deve ter pelo menos um item
- Todos os itens devem ter título
- Ordem deve ser sequencial

**Response 201:**
```json
{
  "id": 2,
  "name": "Checklist Civil",
  "actionType": "Civil",
  "items": [
    {
      "id": "item2",
      "title": "Analisar documentos",
      "description": "Analisar todos os documentos do caso",
      "isRequired": true,
      "order": 0,
      "defaultDeadline": 5,
      "subtasks": []
    }
  ],
  "isActive": true,
  "tenantId": 1,
  "createdAt": "2024-01-02T00:00:00Z",
  "updatedAt": "2024-01-02T00:00:00Z"
}
```

---

### 4. Atualizar Checklist

**PUT** `/api/checklists/:id`

Atualiza um checklist existente.

**Permissões Necessárias:**
- `settings:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Checklist Civil (Atualizado)",
  "items": [
    {
      "id": "item2",
      "title": "Analisar documentos (Atualizado)",
      "order": 0
    }
  ]
}
```

**Response 200:**
```json
{
  "id": 2,
  "name": "Checklist Civil (Atualizado)",
  "items": [
    {
      "id": "item2",
      "title": "Analisar documentos (Atualizado)",
      "order": 0
    }
  ],
  "updatedAt": "2024-01-03T00:00:00Z"
}
```

---

### 5. Excluir Checklist

**DELETE** `/api/checklists/:id`

Exclui um checklist.

**Permissões Necessárias:**
- `settings:delete` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 204:** (No Content)

---

### 6. Duplicar Checklist

**POST** `/api/checklists/:id/duplicate`

Duplica um checklist existente.

**Permissões Necessárias:**
- `settings:create` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Checklist Trabalhista (Cópia)"
}
```

**Response 201:**
```json
{
  "id": 3,
  "name": "Checklist Trabalhista (Cópia)",
  "actionType": "Trabalhista",
  "items": [
    {
      "id": "item3",
      "title": "Revisar documentos",
      "isRequired": true,
      "order": 0,
      "subtasks": []
    }
  ],
  "isActive": false,
  "tenantId": 1,
  "createdAt": "2024-01-04T00:00:00Z"
}
```

---

## Estrutura de Itens

### Item Principal
- `id`: Identificador único (gerado automaticamente se não fornecido)
- `title`: Título da tarefa (obrigatório)
- `description`: Descrição detalhada (opcional)
- `isRequired`: Se a tarefa é obrigatória (boolean)
- `order`: Ordem de exibição (número sequencial)
- `defaultDeadline`: Prazo padrão em dias (opcional)
- `subtasks`: Array de subtarefas (opcional)

### Subtarefa
- Mesma estrutura do item principal
- Aninhada dentro de `subtasks` do item pai

---

## Códigos de Erro

### 400 Bad Request
- Dados inválidos
- Itens sem título
- Ordem inválida
- Estrutura de subtarefas inválida

### 401 Unauthorized
- Token ausente ou inválido

### 403 Forbidden
- Usuário não tem permissão

### 404 Not Found
- Checklist não encontrado

### 500 Internal Server Error
- Erro interno do servidor
