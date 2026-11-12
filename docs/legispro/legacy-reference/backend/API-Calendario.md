# API - Módulo Calendário

Documentação completa da API do módulo de Calendário/Agenda.

## Estrutura Geral

O módulo de Calendário é dividido em 6 submódulos principais:
1. **Eventos** - Agenda unificada com visualizações (Dia, Semana, Mês, Lista)
2. **Disponibilidade** - Configuração de horários de trabalho e bloqueios
3. **Prazos Vinculados** - Prazos ligados a processos
4. **Audiências** - Gestão de audiências judiciais
5. **Tarefas Internas** - Tarefas do escritório (Kanban)
6. **Integrações** - Integração com calendários externos (Google Calendar, Outlook)

---

## 1. Eventos

### Endpoints

#### `GET /api/calendar/events`
Lista eventos do calendário.

**Query Parameters:**
- `startDate` (string, ISO datetime) - Data inicial do intervalo
- `endDate` (string, ISO datetime) - Data final do intervalo
- `responsibleId` (number, optional) - ID do responsável
- `type` (string, optional) - Tipo do evento: `audiencia`, `prazo`, `reuniao`, `interno`, `tarefa`
- `processId` (number, optional) - ID do processo relacionado
- `clientId` (number, optional) - ID do cliente relacionado
- `status` (string, optional) - Status: `agendado`, `confirmado`, `concluido`, `cancelado`

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "string",
      "title": "string",
      "description": "string",
      "start": "2024-03-15T09:00:00Z",
      "end": "2024-03-15T10:00:00Z",
      "type": "audiencia",
      "relatedProcessId": 1,
      "relatedProcessNumber": "0000123-45.2023.8.26.0100",
      "relatedClientId": 1,
      "relatedClientName": "João Silva",
      "status": "agendado",
      "responsibleId": 1,
      "responsibleName": "Dr. Carlos",
      "location": "Fórum Central - Sala 101",
      "priority": "alta",
      "recurrence": {
        "type": "weekly",
        "interval": 1,
        "daysOfWeek": [1, 3, 5]
      },
      "color": "#FF5733",
      "createdAt": "2024-01-15T10:00:00Z",
      "updatedAt": "2024-01-15T10:00:00Z"
    }
  ]
}
```

#### `GET /api/calendar/events/:id`
Obtém um evento específico.

#### `POST /api/calendar/events`
Cria um novo evento.

**Body:**
```json
{
  "title": "string",
  "description": "string",
  "start": "2024-03-15T09:00:00Z",
  "end": "2024-03-15T10:00:00Z",
  "type": "audiencia",
  "relatedProcessId": 1,
  "relatedClientId": 1,
  "responsibleId": 1,
  "location": "string",
  "priority": "normal",
  "recurrence": {
    "type": "weekly",
    "interval": 1,
    "daysOfWeek": [1, 3, 5]
  },
  "color": "#FF5733"
}
```

#### `PUT /api/calendar/events/:id`
Atualiza um evento existente.

#### `DELETE /api/calendar/events/:id`
Deleta um evento.

#### `PATCH /api/calendar/events/:id/status`
Atualiza apenas o status de um evento.

**Body:**
```json
{
  "status": "confirmado"
}
```

---

## 2. Disponibilidade

### Endpoints

#### `GET /api/calendar/availability/configs`
Lista configurações de disponibilidade.

**Query Parameters:**
- `userId` (number, optional) - ID do usuário

#### `POST /api/calendar/availability/configs`
Cria uma configuração de disponibilidade (horário por dia da semana).

**Body:**
```json
{
  "userId": 1,
  "dayOfWeek": 1,
  "startTime": "08:00",
  "endTime": "18:00",
  "isActive": true
}
```

#### `PUT /api/calendar/availability/configs/:id`
Atualiza uma configuração.

#### `DELETE /api/calendar/availability/configs/:id`
Deleta uma configuração.

#### `GET /api/calendar/availability/blocks`
Lista bloqueios de tempo (férias, indisponibilidade).

#### `POST /api/calendar/availability/blocks`
Cria um bloqueio de tempo.

**Body:**
```json
{
  "userId": 1,
  "title": "Férias",
  "description": "Período de férias",
  "start": "2024-07-01T00:00:00Z",
  "end": "2024-07-15T23:59:59Z",
  "type": "vacation"
}
```

#### `DELETE /api/calendar/availability/blocks/:id`
Deleta um bloqueio.

---

## 3. Prazos Vinculados

### Endpoints

#### `GET /api/calendar/deadlines`
Lista prazos vinculados.

**Query Parameters:**
- `processId` (number, optional)
- `status` (string, optional) - `pendente`, `concluido`, `atrasado`

#### `POST /api/calendar/deadlines`
Cria um novo prazo.

**Body:**
```json
{
  "processId": 1,
  "title": "Prazo para Contestação",
  "description": "Prazo final para apresentar contestação",
  "dueDate": "2024-03-20",
  "alertDays": [1, 3, 7]
}
```

#### `PUT /api/calendar/deadlines/:id`
Atualiza um prazo.

#### `DELETE /api/calendar/deadlines/:id`
Deleta um prazo.

#### `PATCH /api/calendar/deadlines/:id/complete`
Marca um prazo como concluído.

**Body:**
```json
{
  "completedBy": 1
}
```

---

## 4. Audiências

### Endpoints

#### `GET /api/calendar/hearings`
Lista audiências.

**Query Parameters:**
- `processId` (number, optional)
- `status` (string, optional) - `agendada`, `realizada`, `adiada`, `cancelada`

#### `POST /api/calendar/hearings`
Cria uma nova audiência.

**Body:**
```json
{
  "processId": 1,
  "clientId": 1,
  "court": "1ª Vara Cível",
  "location": "Fórum Central - Sala 101",
  "date": "2024-03-15T09:00:00Z",
  "type": "Audiência de Conciliação",
  "status": "agendada",
  "responsibleId": 1
}
```

#### `PUT /api/calendar/hearings/:id`
Atualiza uma audiência.

#### `DELETE /api/calendar/hearings/:id`
Deleta uma audiência.

#### `PATCH /api/calendar/hearings/:id/result`
Atualiza o resultado de uma audiência.

**Body:**
```json
{
  "status": "realizada",
  "result": "Acordo homologado",
  "notes": "Acordo celebrado entre as partes"
}
```

---

## 5. Tarefas Internas

### Endpoints

#### `GET /api/calendar/tasks`
Lista tarefas internas.

**Query Parameters:**
- `processId` (number, optional)
- `status` (string, optional) - `pendente`, `em_andamento`, `concluida`

#### `POST /api/calendar/tasks`
Cria uma nova tarefa.

**Body:**
```json
{
  "title": "Revisar documentos",
  "description": "Revisar documentos do processo",
  "processId": 1,
  "status": "pendente",
  "priority": "normal",
  "dueDate": "2024-03-20",
  "responsibleId": 1,
  "assignedTo": 2,
  "tags": ["urgente", "documentos"]
}
```

#### `PUT /api/calendar/tasks/:id`
Atualiza uma tarefa.

#### `DELETE /api/calendar/tasks/:id`
Deleta uma tarefa.

#### `PATCH /api/calendar/tasks/:id/move`
Move uma tarefa para outro status (Kanban).

**Body:**
```json
{
  "status": "em_andamento"
}
```

---

## 6. Integrações

### Endpoints

#### `GET /api/calendar/integrations`
Lista integrações disponíveis.

#### `POST /api/calendar/integrations/:id/connect`
Conecta uma integração (Google Calendar, Outlook, etc.).

**Body:**
```json
{
  "config": {
    "clientId": "string",
    "clientSecret": "string",
    "accessToken": "string",
    "refreshToken": "string",
    "calendarId": "string"
  }
}
```

#### `POST /api/calendar/integrations/:id/disconnect`
Desconecta uma integração.

#### `POST /api/calendar/integrations/:id/sync`
Sincroniza eventos com a integração externa.

---

## Regras de Negócio

### Eventos

1. **Conflitos de Horário**: O sistema deve detectar conflitos quando dois eventos do mesmo responsável se sobrepõem.
2. **Recorrência**: Eventos recorrentes devem gerar múltiplas ocorrências automaticamente.
3. **Notificações**: Enviar notificações para eventos próximos (configurável por usuário).
4. **Multi-tenant**: Todos os eventos devem estar associados a um `tenantId`.

### Disponibilidade

1. **Horários de Trabalho**: Cada usuário pode configurar horários diferentes por dia da semana.
2. **Bloqueios**: Bloqueios podem ser globais (todos os usuários) ou específicos por usuário.
3. **Validação**: Não permitir criar eventos fora dos horários de disponibilidade (opcional, configurável).

### Prazos

1. **Alertas**: Alertas devem ser enviados nos dias configurados antes do vencimento.
2. **Status Automático**: Prazos vencidos devem ser marcados como `atrasado` automaticamente.
3. **Vinculação**: Prazos devem estar sempre vinculados a um processo.

### Audiências

1. **Status**: Audiências podem ser agendadas, realizadas, adiadas ou canceladas.
2. **Resultado**: Apenas audiências realizadas podem ter resultado.
3. **Notificações**: Enviar lembretes antes da audiência (configurável).

### Tarefas

1. **Kanban**: Tarefas podem ser movidas entre colunas (Pendente, Em Andamento, Concluída).
2. **Atribuição**: Tarefas podem ser atribuídas a diferentes usuários.
3. **Tags**: Sistema de tags para categorização.

### Integrações

1. **Sincronização Bidirecional**: Eventos podem ser sincronizados com calendários externos.
2. **Autenticação OAuth**: Google Calendar e Outlook requerem OAuth 2.0.
3. **Webhooks**: Suporte a webhooks para sincronização em tempo real.

---

## Estrutura de Banco de Dados

### Tabela: `calendar_events`
- `id` (UUID, PK)
- `title` (string)
- `description` (text, nullable)
- `start` (timestamp)
- `end` (timestamp)
- `type` (enum)
- `related_process_id` (integer, FK, nullable)
- `related_client_id` (integer, FK, nullable)
- `status` (enum)
- `responsible_id` (integer, FK)
- `location` (string, nullable)
- `priority` (enum)
- `recurrence` (jsonb, nullable)
- `color` (string, nullable)
- `tenant_id` (UUID, FK)
- `created_at` (timestamp)
- `updated_at` (timestamp)

### Tabela: `availability_configs`
- `id` (UUID, PK)
- `user_id` (integer, FK)
- `day_of_week` (integer, 0-6)
- `start_time` (time)
- `end_time` (time)
- `is_active` (boolean)
- `tenant_id` (UUID, FK)
- `created_at` (timestamp)
- `updated_at` (timestamp)

### Tabela: `time_blocks`
- `id` (UUID, PK)
- `user_id` (integer, FK)
- `title` (string)
- `description` (text, nullable)
- `start` (timestamp)
- `end` (timestamp)
- `type` (enum: vacation, unavailable, custom)
- `is_active` (boolean)
- `tenant_id` (UUID, FK)
- `created_at` (timestamp)
- `updated_at` (timestamp)

### Tabela: `deadlines`
- `id` (UUID, PK)
- `process_id` (integer, FK)
- `title` (string)
- `description` (text, nullable)
- `due_date` (date)
- `alert_days` (integer[], array)
- `status` (enum)
- `completed_at` (timestamp, nullable)
- `completed_by` (integer, FK, nullable)
- `tenant_id` (UUID, FK)
- `created_at` (timestamp)
- `updated_at` (timestamp)

### Tabela: `hearings`
- `id` (UUID, PK)
- `process_id` (integer, FK)
- `client_id` (integer, FK)
- `court` (string)
- `location` (string)
- `date` (timestamp)
- `type` (string)
- `status` (enum)
- `result` (text, nullable)
- `notes` (text, nullable)
- `responsible_id` (integer, FK)
- `tenant_id` (UUID, FK)
- `created_at` (timestamp)
- `updated_at` (timestamp)

### Tabela: `tasks`
- `id` (UUID, PK)
- `title` (string)
- `description` (text, nullable)
- `process_id` (integer, FK, nullable)
- `status` (enum)
- `priority` (enum)
- `due_date` (date, nullable)
- `responsible_id` (integer, FK)
- `assigned_to` (integer, FK, nullable)
- `tags` (string[], array, nullable)
- `completed_at` (timestamp, nullable)
- `tenant_id` (UUID, FK)
- `created_at` (timestamp)
- `updated_at` (timestamp)

### Tabela: `integrations`
- `id` (UUID, PK)
- `type` (enum: google_calendar, outlook, webhook)
- `status` (enum: disconnected, connected, syncing, error)
- `name` (string)
- `config` (jsonb, nullable)
- `last_sync_at` (timestamp, nullable)
- `error_message` (text, nullable)
- `user_id` (integer, FK)
- `tenant_id` (UUID, FK)
- `created_at` (timestamp)
- `updated_at` (timestamp)

---

## Autenticação

Todos os endpoints requerem autenticação JWT. O token deve ser enviado no header:
```
Authorization: Bearer <token>
```

## Multi-tenant

Todos os endpoints devem filtrar dados pelo `tenantId` do usuário autenticado. O `tenantId` é obtido do token JWT.

## Paginação

Endpoints de listagem suportam paginação:
- `page` (number, default: 1)
- `limit` (number, default: 20)

Response inclui metadados:
```json
{
  "success": true,
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  }
}
```

## Tratamento de Erros

Todos os erros seguem o formato:
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Mensagem de erro amigável",
    "details": {}
  }
}
```

Códigos de erro comuns:
- `VALIDATION_ERROR` - Erro de validação
- `NOT_FOUND` - Recurso não encontrado
- `UNAUTHORIZED` - Não autorizado
- `FORBIDDEN` - Acesso negado
- `CONFLICT` - Conflito (ex: evento com conflito de horário)
