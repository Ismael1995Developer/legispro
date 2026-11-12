# API - Regras de Risco Jurídico

## Visão Geral

Este documento especifica todas as APIs necessárias para o módulo de regras de risco jurídico do sistema LegisPro.

**Base URL**: `/api`

**Autenticação**: Todas as rotas requerem autenticação via Bearer Token (JWT).

**Multi-tenancy**: Todas as rotas devem filtrar por `tenantId` do usuário autenticado, exceto para `GLOBAL_ADMIN`.

---

## Endpoints

### 1. Listar Regras de Risco

**GET** `/api/risk-rules`

Lista todas as regras de risco do tenant.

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
    "name": "Risco por Valor da Causa",
    "actionType": "Trabalhista",
    "criteria": [
      {
        "id": "crit1",
        "field": "case_value",
        "operator": "gt",
        "value": 100000,
        "points": 20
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

### 2. Buscar Regra por ID

**GET** `/api/risk-rules/:id`

Retorna os detalhes completos de uma regra de risco.

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
{
  "id": 1,
  "name": "Risco por Valor da Causa",
  "actionType": "Trabalhista",
  "criteria": [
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
  ],
  "isActive": true,
  "tenantId": 1,
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
}
```

---

### 3. Criar Regra de Risco

**POST** `/api/risk-rules`

Cria uma nova regra de risco.

**Permissões Necessárias:**
- `settings:create` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Risco por Complexidade",
  "actionType": "Civil",
  "criteria": [
    {
      "field": "complexity",
      "operator": "eq",
      "value": "alta",
      "points": 30
    }
  ],
  "isActive": true
}
```

**Validações:**
- Nome é obrigatório
- Deve ter pelo menos um critério
- Campo deve ser válido
- Operador deve ser válido
- Pontos devem ser >= 0

**Response 201:**
```json
{
  "id": 2,
  "name": "Risco por Complexidade",
  "actionType": "Civil",
  "criteria": [
    {
      "id": "crit3",
      "field": "complexity",
      "operator": "eq",
      "value": "alta",
      "points": 30
    }
  ],
  "isActive": true,
  "tenantId": 1,
  "createdAt": "2024-01-02T00:00:00Z",
  "updatedAt": "2024-01-02T00:00:00Z"
}
```

---

### 4. Atualizar Regra

**PUT** `/api/risk-rules/:id`

Atualiza uma regra de risco existente.

**Permissões Necessárias:**
- `settings:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Risco por Complexidade (Atualizado)",
  "criteria": [
    {
      "id": "crit3",
      "field": "complexity",
      "operator": "eq",
      "value": "alta",
      "points": 35
    }
  ]
}
```

**Response 200:**
```json
{
  "id": 2,
  "name": "Risco por Complexidade (Atualizado)",
  "criteria": [
    {
      "id": "crit3",
      "field": "complexity",
      "operator": "eq",
      "value": "alta",
      "points": 35
    }
  ],
  "updatedAt": "2024-01-03T00:00:00Z"
}
```

---

### 5. Excluir Regra

**DELETE** `/api/risk-rules/:id`

Exclui uma regra de risco.

**Permissões Necessárias:**
- `settings:delete` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 204:** (No Content)

---

### 6. Calcular Risco

**POST** `/api/risk-rules/calculate`

Calcula o risco baseado em dados de entrada, aplicando todas as regras ativas.

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "caseValue": 150000,
  "clientType": "pessoa_juridica",
  "complexity": "alta",
  "actionType": "Trabalhista"
}
```

**Response 200:**
```json
{
  "totalPoints": 50,
  "riskLevel": "medium",
  "breakdown": [
    {
      "criterion": "Risco por Valor da Causa: Valor da Causa > 100000",
      "points": 20,
      "applied": true
    },
    {
      "criterion": "Risco por Valor da Causa: Tipo de Cliente = pessoa_juridica",
      "points": 10,
      "applied": true
    },
    {
      "criterion": "Risco por Complexidade: Complexidade = alta",
      "points": 30,
      "applied": true
    }
  ]
}
```

**Lógica de Cálculo:**
1. Buscar todas as regras ativas
2. Filtrar por tipo de ação (se especificado)
3. Avaliar cada critério de cada regra
4. Somar pontos dos critérios aplicados
5. Classificar risco:
   - Baixo: 0-30 pontos
   - Médio: 31-70 pontos
   - Alto: 71+ pontos

---

## Campos de Critério

### case_value
- Tipo: número
- Operadores: `gt`, `gte`, `lt`, `lte`, `eq`
- Exemplo: `{"field": "case_value", "operator": "gt", "value": 100000}`

### client_type
- Tipo: string
- Operadores: `eq`, `in`
- Valores: `pessoa_fisica`, `pessoa_juridica`, `governo`
- Exemplo: `{"field": "client_type", "operator": "eq", "value": "pessoa_juridica"}`

### complexity
- Tipo: string
- Operadores: `eq`, `in`
- Valores: `baixa`, `media`, `alta`
- Exemplo: `{"field": "complexity", "operator": "eq", "value": "alta"}`

---

## Códigos de Erro

### 400 Bad Request
- Dados inválidos
- Critérios inválidos
- Operadores inválidos
- Pontos negativos

### 401 Unauthorized
- Token ausente ou inválido

### 403 Forbidden
- Usuário não tem permissão

### 404 Not Found
- Regra não encontrada

### 500 Internal Server Error
- Erro interno do servidor
