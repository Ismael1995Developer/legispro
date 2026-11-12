# API - Parâmetros Financeiros

## Visão Geral

Este documento especifica todas as APIs necessárias para o módulo de parâmetros financeiros (regras de honorários) do sistema LegisPro.

**Base URL**: `/api`

**Autenticação**: Todas as rotas requerem autenticação via Bearer Token (JWT).

**Multi-tenancy**: Todas as rotas devem filtrar por `tenantId` do usuário autenticado, exceto para `GLOBAL_ADMIN`.

---

## Endpoints

### 1. Listar Regras de Honorários

**GET** `/api/finance/fee-rules`

Lista todas as regras de honorários do tenant.

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
[
  {
    "id": 1,
    "name": "Honorários Trabalhistas Padrão",
    "actionType": "Trabalhista",
    "baseType": "percentage",
    "fixedValue": null,
    "percentage": 20,
    "minimumFee": 1000,
    "riskLevel": "medium",
    "conditions": [
      {
        "id": "cond1",
        "field": "case_value",
        "operator": "gt",
        "value": 100000,
        "thenPercentage": 15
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

**GET** `/api/finance/fee-rules/:id`

Retorna os detalhes completos de uma regra.

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
{
  "id": 1,
  "name": "Honorários Trabalhistas Padrão",
  "actionType": "Trabalhista",
  "baseType": "percentage",
  "percentage": 20,
  "minimumFee": 1000,
  "riskLevel": "medium",
  "conditions": [],
  "isActive": true,
  "tenantId": 1,
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
}
```

---

### 3. Criar Regra de Honorários

**POST** `/api/finance/fee-rules`

Cria uma nova regra de honorários.

**Permissões Necessárias:**
- `settings:create` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Honorários Civis",
  "actionType": "Civil",
  "baseType": "mixed",
  "fixedValue": 500,
  "percentage": 15,
  "minimumFee": 2000,
  "riskLevel": "low",
  "conditions": [
    {
      "field": "case_value",
      "operator": "gt",
      "value": 50000,
      "thenPercentage": 20
    }
  ],
  "isActive": true
}
```

**Validações:**
- Nome é obrigatório
- baseType deve ser: 'fixed', 'percentage' ou 'mixed'
- Se baseType for 'fixed' ou 'mixed', fixedValue deve ser >= 0
- Se baseType for 'percentage' ou 'mixed', percentage deve estar entre 0-100
- minimumFee deve ser >= 0
- riskLevel deve ser: 'low', 'medium' ou 'high' (opcional)
- Condições devem ser válidas

**Response 201:**
```json
{
  "id": 2,
  "name": "Honorários Civis",
  "baseType": "mixed",
  "fixedValue": 500,
  "percentage": 15,
  "minimumFee": 2000,
  "isActive": true,
  "tenantId": 1,
  "createdAt": "2024-01-02T00:00:00Z"
}
```

---

### 4. Atualizar Regra

**PUT** `/api/finance/fee-rules/:id`

Atualiza uma regra existente.

**Permissões Necessárias:**
- `settings:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Honorários Civis (Atualizado)",
  "percentage": 18,
  "minimumFee": 2500
}
```

**Response 200:**
```json
{
  "id": 2,
  "name": "Honorários Civis (Atualizado)",
  "percentage": 18,
  "minimumFee": 2500,
  "updatedAt": "2024-01-03T00:00:00Z"
}
```

---

### 5. Excluir Regra

**DELETE** `/api/finance/fee-rules/:id`

Exclui uma regra de honorários.

**Permissões Necessárias:**
- `settings:delete` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 204:** (No Content)

---

### 6. Calcular Honorários

**POST** `/api/finance/calculate`

Calcula honorários baseado em uma simulação, aplicando as regras ativas.

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "caseValue": 100000,
  "actionType": "Trabalhista",
  "riskLevel": "medium"
}
```

**Response 200:**
```json
{
  "baseValue": 100000,
  "percentage": 20,
  "fixedValue": 0,
  "minimumFee": 1000,
  "finalValue": 20000,
  "appliedRule": {
    "id": 1,
    "name": "Honorários Trabalhistas Padrão",
    "baseType": "percentage",
    "percentage": 20,
    "minimumFee": 1000
  },
  "breakdown": {
    "percentageAmount": 20000,
    "fixedAmount": 0,
    "minimumApplied": false
  }
}
```

**Lógica de Cálculo:**
1. Buscar regras ativas que correspondam aos critérios (actionType, riskLevel)
2. Aplicar condições (se houver)
3. Calcular:
   - `percentageAmount = baseValue * (percentage / 100)`
   - `fixedAmount = fixedValue || 0`
   - `total = percentageAmount + fixedAmount`
   - `finalValue = Math.max(total, minimumFee)`
4. Retornar breakdown completo

---

## Regras de Cálculo

### Tipo: Fixed
- Apenas valor fixo é aplicado
- `finalValue = Math.max(fixedValue, minimumFee)`

### Tipo: Percentage
- Apenas percentual é aplicado
- `finalValue = Math.max(baseValue * (percentage / 100), minimumFee)`

### Tipo: Mixed
- Soma de fixo + percentual
- `finalValue = Math.max(fixedValue + (baseValue * (percentage / 100)), minimumFee)`

### Condições
- Condições são avaliadas em ordem
- Primeira condição que corresponder aplica seus valores (`thenPercentage`, `thenFixed`)
- Se nenhuma condição corresponder, usa valores base da regra

---

## Códigos de Erro

### 400 Bad Request
- Dados inválidos
- Valores negativos
- Percentual fora do range 0-100
- Condições inválidas

### 401 Unauthorized
- Token ausente ou inválido

### 403 Forbidden
- Usuário não tem permissão

### 404 Not Found
- Regra não encontrada

### 500 Internal Server Error
- Erro interno do servidor
