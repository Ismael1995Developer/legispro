# API - Automações

## Visão Geral

Este documento especifica todas as APIs necessárias para o módulo de automações do sistema LegisPro.

**Base URL**: `/api`

**Autenticação**: Todas as rotas requerem autenticação via Bearer Token (JWT).

**Multi-tenancy**: Todas as rotas devem filtrar por `tenantId` do usuário autenticado, exceto para `GLOBAL_ADMIN`.

---

## Endpoints

### 1. Listar Automações

**GET** `/api/automations`

Lista todas as automações do tenant.

**Query Parameters:**
- `type` (opcional): Filtrar por tipo (reminder, message, deadline, task)
- `is_active` (opcional): Filtrar por status (true/false)

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
[
  {
    "id": 1,
    "name": "Lembrete de Prazo - 2 dias antes",
    "type": "reminder",
    "trigger": {
      "type": "deadline_approaching",
      "config": {
        "daysBefore": 2
      }
    },
    "action": {
      "type": "send_email",
      "config": {
        "template": "deadline_reminder",
        "recipients": ["advogado@exemplo.com"]
      }
    },
    "isActive": true,
    "tenantId": 1,
    "createdAt": "2024-01-01T00:00:00Z",
    "updatedAt": "2024-01-01T00:00:00Z"
  }
]
```

---

### 2. Buscar Automação por ID

**GET** `/api/automations/:id`

Retorna os detalhes completos de uma automação.

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
{
  "id": 1,
  "name": "Lembrete de Prazo - 2 dias antes",
  "type": "reminder",
  "trigger": {
    "type": "deadline_approaching",
    "config": {
      "daysBefore": 2
    }
  },
  "action": {
    "type": "send_email",
    "config": {
      "template": "deadline_reminder",
      "recipients": ["advogado@exemplo.com"]
    }
  },
  "isActive": true,
  "tenantId": 1,
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
  }
}
```

---

### 3. Criar Automação

**POST** `/api/automations`

Cria uma nova automação.

**Permissões Necessárias:**
- `settings:create` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Notificar Novo Processo",
  "type": "message",
  "trigger": {
    "type": "new_process",
    "config": {
      "processType": "Trabalhista"
    }
  },
  "action": {
    "type": "send_whatsapp",
    "config": {
      "template": "new_process_notification",
      "recipients": ["+5511999999999"]
    }
  },
  "isActive": true
}
```

**Validações:**
- Nome é obrigatório
- Tipo deve ser válido
- Trigger deve ser válido
- Action deve ser válida
- Configurações devem corresponder ao tipo de trigger/action

**Response 201:**
```json
{
  "id": 2,
  "name": "Notificar Novo Processo",
  "type": "message",
  "trigger": {
    "type": "new_process",
    "config": {
      "processType": "Trabalhista"
    }
  },
  "action": {
    "type": "send_whatsapp",
    "config": {
      "template": "new_process_notification",
      "recipients": ["+5511999999999"]
    }
  },
  "isActive": true,
  "tenantId": 1,
  "createdAt": "2024-01-02T00:00:00Z",
  "updatedAt": "2024-01-02T00:00:00Z"
}
```

---

### 4. Atualizar Automação

**PUT** `/api/automations/:id`

Atualiza uma automação existente.

**Permissões Necessárias:**
- `settings:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Notificar Novo Processo (Atualizado)",
  "isActive": false
}
```

**Response 200:**
```json
{
  "id": 2,
  "name": "Notificar Novo Processo (Atualizado)",
  "isActive": false,
  "updatedAt": "2024-01-03T00:00:00Z"
}
```

---

### 5. Excluir Automação

**DELETE** `/api/automations/:id`

Exclui uma automação.

**Permissões Necessárias:**
- `settings:delete` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 204:** (No Content)

---

### 6. Duplicar Automação

**POST** `/api/automations/:id/duplicate`

Duplica uma automação existente.

**Permissões Necessárias:**
- `settings:create` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Lembrete de Prazo - 2 dias antes (Cópia)"
}
```

**Response 201:**
```json
{
  "id": 3,
  "name": "Lembrete de Prazo - 2 dias antes (Cópia)",
  "type": "reminder",
  "trigger": {
    "type": "deadline_approaching",
    "config": {
      "daysBefore": 2
    }
  },
  "action": {
    "type": "send_email",
    "config": {
      "template": "deadline_reminder",
      "recipients": ["advogado@exemplo.com"]
    }
  },
  "isActive": false,
  "tenantId": 1,
  "createdAt": "2024-01-04T00:00:00Z"
}
```

---

### 7. Ativar/Desativar Automação

**PUT** `/api/automations/:id/toggle-active`

Ativa ou desativa uma automação.

**Permissões Necessárias:**
- `settings:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "isActive": false
}
```

**Response 200:**
```json
{
  "id": 1,
  "isActive": false,
  "updatedAt": "2024-01-05T00:00:00Z"
}
```

---

## Tipos de Gatilho

### new_process
- Acionado quando um novo processo é criado
- Config: `processType` (opcional)

### deadline_approaching
- Acionado quando um prazo está se aproximando
- Config: `daysBefore` (obrigatório)

### status_change
- Acionado quando o status de um processo muda
- Config: `statusFrom`, `statusTo` (opcionais)

### custom
- Gatilho personalizado (implementação futura)

---

## Tipos de Ação

### send_email
- Envia e-mail
- Config: `template`, `recipients`

### send_whatsapp
- Envia mensagem WhatsApp
- Config: `template`, `recipients`

### create_task
- Cria uma tarefa
- Config: `taskTitle`, `taskDescription`

### send_notification
- Envia notificação no sistema
- Config: `notificationMessage`

---

## Códigos de Erro

### 400 Bad Request
- Dados inválidos
- Trigger ou Action inválidos
- Configurações incompletas

### 401 Unauthorized
- Token ausente ou inválido

### 403 Forbidden
- Usuário não tem permissão

### 404 Not Found
- Automação não encontrada

### 500 Internal Server Error
- Erro interno do servidor
