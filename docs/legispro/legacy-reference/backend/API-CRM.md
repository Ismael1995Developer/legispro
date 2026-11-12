# API - CRM Jurídico Inteligente

## Visão Geral

Documentação completa dos endpoints da API para o módulo de CRM (Customer Relationship Management) do sistema LegisPro.

## Autenticação

Todos os endpoints requerem autenticação via JWT. O token deve ser enviado no header:

```
Authorization: Bearer <token>
```

O token contém as informações do usuário, incluindo `userId`, `tenantId` e `role`.

## Endpoints

### Leads

#### Listar Leads

```http
GET /api/crm/leads
```

**Query Parameters:**
- `status` (opcional): Filtrar por status (`novo`, `em_contato`, `proposta`, `negociacao`, `fechado`, `perdido`)
- `source` (opcional): Filtrar por origem (`website`, `google`, `facebook`, `referral`, `direct`, `other`)
- `assignedTo` (opcional): Filtrar por responsável (ID do usuário)
- `search` (opcional): Busca por nome, email ou telefone
- `page` (opcional): Número da página (padrão: 1)
- `limit` (opcional): Itens por página (padrão: 20)

**Response 200:**
```json
{
  "leads": [
    {
      "id": 1,
      "name": "Maria Silva",
      "email": "maria@example.com",
      "phone": "(11) 99999-1111",
      "whatsapp": "(11) 99999-1111",
      "source": "google",
      "status": "em_contato",
      "pipelineStage": "em_contato",
      "estimated_value": 5000,
      "city": "São Paulo",
      "legal_action_type": "Trabalhista",
      "assigned_to": 1,
      "assigned_user": {
        "id": 1,
        "name": "João Silva",
        "email": "joao@example.com"
      },
      "created_at": "2026-01-15T10:00:00Z",
      "updated_at": "2026-01-20T14:30:00Z"
    }
  ],
  "total": 50,
  "page": 1,
  "limit": 20
}
```

#### Buscar Lead por ID

```http
GET /api/crm/leads/:id
```

**Query Parameters:**
- `includeBehavior` (opcional, boolean): Incluir dados de comportamento e score (padrão: false)

**Response 200:**
```json
{
  "id": 1,
  "name": "Maria Silva",
  "email": "maria@example.com",
  "phone": "(11) 99999-1111",
  "whatsapp": "(11) 99999-1111",
  "source": "google",
  "status": "em_contato",
  "pipelineStage": "em_contato",
  "estimated_value": 5000,
  "city": "São Paulo",
  "legal_action_type": "Trabalhista",
  "assigned_to": 1,
  "assigned_user": {
    "id": 1,
    "name": "João Silva",
    "email": "joao@example.com"
  },
  "behavior": {
    "leadId": 1,
    "pagesVisited": [
      {
        "url": "/servicos/trabalhista",
        "title": "Serviços Trabalhistas",
        "timeSpent": 180,
        "timestamp": "2026-01-15T10:00:00Z"
      }
    ],
    "timeOnSite": 345,
    "ctaClicks": 3,
    "source": "Google",
    "device": "desktop",
    "visitCount": 3
  },
  "score": {
    "value": 75,
    "level": "quente",
    "probabilityToClose": 68,
    "recommendedAction": "Contatar imediatamente - Lead muito interessado",
    "factors": [
      {
        "name": "Tempo no site alto",
        "weight": 25,
        "impact": "positive"
      }
    ],
    "lastCalculated": "2026-01-20T14:30:00Z"
  },
  "created_at": "2026-01-15T10:00:00Z",
  "updated_at": "2026-01-20T14:30:00Z"
}
```

#### Criar Lead

```http
POST /api/crm/leads
```

**Request Body:**
```json
{
  "name": "Maria Silva",
  "email": "maria@example.com",
  "phone": "(11) 99999-1111",
  "whatsapp": "(11) 99999-1111",
  "source": "google",
  "status": "novo",
  "pipelineStage": "novo_lead",
  "estimated_value": 5000,
  "city": "São Paulo",
  "legal_action_type": "Trabalhista",
  "assigned_to": 1,
  "notes": "Cliente interessado em ação trabalhista"
}
```

**Response 201:**
```json
{
  "id": 1,
  "name": "Maria Silva",
  "email": "maria@example.com",
  "phone": "(11) 99999-1111",
  "whatsapp": "(11) 99999-1111",
  "source": "google",
  "status": "novo",
  "pipelineStage": "novo_lead",
  "estimated_value": 5000,
  "city": "São Paulo",
  "legal_action_type": "Trabalhista",
  "assigned_to": 1,
  "created_at": "2026-01-20T14:30:00Z",
  "updated_at": "2026-01-20T14:30:00Z"
}
```

#### Atualizar Lead

```http
PUT /api/crm/leads/:id
```

**Request Body:**
```json
{
  "status": "em_contato",
  "pipelineStage": "em_contato",
  "estimated_value": 6000,
  "notes": "Atualizado após contato telefônico"
}
```

**Response 200:**
```json
{
  "id": 1,
  "name": "Maria Silva",
  "status": "em_contato",
  "pipelineStage": "em_contato",
  "estimated_value": 6000,
  "updated_at": "2026-01-20T15:00:00Z"
}
```

#### Excluir Lead

```http
DELETE /api/crm/leads/:id
```

**Response 204:** No Content

#### Converter Lead em Cliente

```http
POST /api/crm/leads/:id/convert
```

**Request Body:**
```json
{
  "client": {
    "name": "Maria Silva",
    "email": "maria@example.com",
    "phone": "(11) 99999-1111",
    "whatsapp": "(11) 99999-1111",
    "notes": "Cliente convertido do lead"
  },
  "process": {
    "description": "Ação trabalhista - Rescisão",
    "notes": "Processo criado automaticamente"
  }
}
```

**Response 201:**
```json
{
  "client": {
    "id": 10,
    "name": "Maria Silva",
    "email": "maria@example.com"
  },
  "process": {
    "id": 5,
    "description": "Ação trabalhista - Rescisão"
  }
}
```

#### Estatísticas de Leads

```http
GET /api/crm/leads/stats
```

**Response 200:**
```json
{
  "total": 50,
  "novos": 15,
  "qualificados": 20,
  "fechados": 10,
  "perdidos": 5,
  "conversion_rate": 20,
  "total_value": 150000
}
```

### Atendimentos

#### Listar Atendimentos

```http
GET /api/crm/attendances
```

**Query Parameters:**
- `leadId` (opcional): Filtrar por lead

**Response 200:**
```json
[
  {
    "id": 1,
    "leadId": 1,
    "lead": {
      "id": 1,
      "name": "Maria Silva"
    },
    "type": "whatsapp",
    "date": "2026-01-20T14:00:00Z",
    "duration": 15,
    "notes": "Cliente interessado em ação trabalhista",
    "nextAction": "Enviar proposta detalhada",
    "nextActionDate": "2026-01-21T10:00:00Z",
    "userId": 1,
    "user": {
      "id": 1,
      "name": "João Silva",
      "email": "joao@example.com"
    },
    "createdAt": "2026-01-20T14:00:00Z",
    "updatedAt": "2026-01-20T14:00:00Z"
  }
]
```

#### Criar Atendimento

```http
POST /api/crm/attendances
```

**Request Body:**
```json
{
  "leadId": 1,
  "type": "whatsapp",
  "date": "2026-01-20T14:00:00Z",
  "duration": 15,
  "notes": "Cliente interessado em ação trabalhista",
  "nextAction": "Enviar proposta detalhada",
  "nextActionDate": "2026-01-21T10:00:00Z"
}
```

**Response 201:**
```json
{
  "id": 1,
  "leadId": 1,
  "type": "whatsapp",
  "date": "2026-01-20T14:00:00Z",
  "duration": 15,
  "notes": "Cliente interessado em ação trabalhista",
  "nextAction": "Enviar proposta detalhada",
  "nextActionDate": "2026-01-21T10:00:00Z",
  "userId": 1,
  "createdAt": "2026-01-20T14:00:00Z",
  "updatedAt": "2026-01-20T14:00:00Z"
}
```

### Retornos Agendados

#### Listar Retornos

```http
GET /api/crm/followups
```

**Query Parameters:**
- `leadId` (opcional): Filtrar por lead
- `status` (opcional): Filtrar por status (`pendente`, `concluido`, `cancelado`)
- `dateFrom` (opcional): Data inicial (YYYY-MM-DD)
- `dateTo` (opcional): Data final (YYYY-MM-DD)

**Response 200:**
```json
[
  {
    "id": 1,
    "leadId": 1,
    "lead": {
      "id": 1,
      "name": "Maria Silva"
    },
    "date": "2026-01-21",
    "time": "14:00",
    "type": "telefone",
    "notes": "Retornar ligação para discutir proposta",
    "status": "pendente",
    "userId": 1,
    "user": {
      "id": 1,
      "name": "João Silva",
      "email": "joao@example.com"
    },
    "createdAt": "2026-01-20T14:00:00Z",
    "updatedAt": "2026-01-20T14:00:00Z"
  }
]
```

#### Criar Retorno

```http
POST /api/crm/followups
```

**Request Body:**
```json
{
  "leadId": 1,
  "date": "2026-01-21",
  "time": "14:00",
  "type": "telefone",
  "notes": "Retornar ligação para discutir proposta"
}
```

#### Marcar Retorno como Concluído

```http
PATCH /api/crm/followups/:id/complete
```

**Response 200:**
```json
{
  "id": 1,
  "status": "concluido",
  "completedAt": "2026-01-21T14:00:00Z"
}
```

### Automações

#### Listar Regras de Automação

```http
GET /api/crm/automations
```

**Response 200:**
```json
[
  {
    "id": 1,
    "name": "Boas-vindas para novos leads",
    "trigger": {
      "type": "stage_change",
      "stage": "novo_lead"
    },
    "action": {
      "type": "send_message",
      "messageTemplate": "Olá {{nome}}, obrigado pelo interesse em nossos serviços jurídicos!"
    },
    "isActive": true,
    "createdAt": "2026-01-01T10:00:00Z",
    "updatedAt": "2026-01-01T10:00:00Z"
  }
]
```

#### Criar Regra de Automação

```http
POST /api/crm/automations
```

**Request Body:**
```json
{
  "name": "Boas-vindas para novos leads",
  "trigger": {
    "type": "stage_change",
    "stage": "novo_lead"
  },
  "action": {
    "type": "send_message",
    "messageTemplate": "Olá {{nome}}, obrigado pelo interesse em nossos serviços jurídicos!"
  },
  "isActive": true
}
```

#### Ativar/Desativar Regra

```http
PATCH /api/crm/automations/:id/toggle
```

**Request Body:**
```json
{
  "isActive": false
}
```

## Códigos de Status HTTP

- `200 OK`: Requisição bem-sucedida
- `201 Created`: Recurso criado com sucesso
- `204 No Content`: Requisição bem-sucedida sem conteúdo
- `400 Bad Request`: Dados inválidos
- `401 Unauthorized`: Não autenticado
- `403 Forbidden`: Sem permissão
- `404 Not Found`: Recurso não encontrado
- `500 Internal Server Error`: Erro interno do servidor

## Permissões

- **GLOBAL_ADMIN**: Acesso total a todos os leads de todos os tenants
- **TENANT_ADMIN**: Acesso total aos leads do próprio tenant
- **ADMIN**: Acesso total aos leads do próprio tenant
- **LAWYER**: Acesso aos leads atribuídos a ele
- **ASSISTANT**: Acesso aos leads atribuídos ao time
- **INTERN**: Acesso somente leitura aos leads atribuídos ao time

## Filtros por Tenant

Todos os endpoints automaticamente filtram dados pelo `tenantId` do usuário autenticado, exceto para `GLOBAL_ADMIN` que tem acesso a todos os tenants.
