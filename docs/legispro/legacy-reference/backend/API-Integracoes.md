# API - Integrações Externas

## Visão Geral

Este documento especifica todas as APIs necessárias para o módulo de integrações externas do sistema LegisPro.

**Base URL**: `/api`

**Autenticação**: Todas as rotas requerem autenticação via Bearer Token (JWT).

**Multi-tenancy**: Todas as rotas devem filtrar por `tenantId` do usuário autenticado, exceto para `GLOBAL_ADMIN`.

---

## Endpoints

### 1. Listar Integrações

**GET** `/api/integrations`

Lista todas as integrações configuradas do tenant.

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
[
  {
    "id": 1,
    "type": "whatsapp",
    "name": "WhatsApp Business API",
    "status": "connected",
    "config": {
      "token": "***",
      "phoneNumber": "+5511999999999",
      "apiUrl": "https://api.whatsapp.com"
    },
    "tenantId": 1,
    "createdAt": "2024-01-01T00:00:00Z",
    "updatedAt": "2024-01-01T00:00:00Z"
  }
]
```

---

### 2. Buscar Integração por Tipo

**GET** `/api/integrations/:type`

Retorna a integração de um tipo específico (whatsapp, smtp, google_calendar).

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
{
  "id": 1,
  "type": "whatsapp",
  "name": "WhatsApp Business API",
  "status": "connected",
  "config": {
    "token": "***",
    "phoneNumber": "+5511999999999"
  },
  "tenantId": 1,
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
}
```

**Response 404:** Se não houver integração do tipo especificado

---

### 3. Criar ou Atualizar Integração

**PUT** `/api/integrations/:type`

Cria ou atualiza uma integração do tipo especificado.

**Permissões Necessárias:**
- `settings:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "type": "whatsapp",
  "config": {
    "token": "seu_token_aqui",
    "phoneNumber": "+5511999999999",
    "apiUrl": "https://api.whatsapp.com"
  }
}
```

**Validações:**
- Tipo deve ser válido: `whatsapp`, `smtp`, `google_calendar`
- Config deve corresponder ao tipo
- Para WhatsApp: token e phoneNumber obrigatórios
- Para SMTP: host, port, username, password, fromEmail obrigatórios

**Response 200:**
```json
{
  "id": 1,
  "type": "whatsapp",
  "name": "WhatsApp Business API",
  "status": "pending",
  "config": {
    "token": "***",
    "phoneNumber": "+5511999999999"
  },
  "tenantId": 1,
  "updatedAt": "2024-01-02T00:00:00Z"
}
```

---

### 4. Testar Conexão

**POST** `/api/integrations/:type/test`

Testa a conexão de uma integração específica.

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
{
  "success": true,
  "message": "Conexão testada com sucesso",
  "details": {
    "responseTime": 250,
    "statusCode": 200
  }
}
```

**Response 200 (Erro):**
```json
{
  "success": false,
  "message": "Falha ao conectar: Token inválido",
  "details": {
    "error": "Invalid token"
  }
}
```

---

### 5. Remover Integração

**DELETE** `/api/integrations/:type`

Remove uma integração do tenant.

**Permissões Necessárias:**
- `settings:delete` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 204:** (No Content)

---

### 6. Iniciar OAuth Google Calendar

**POST** `/api/integrations/google_calendar/oauth/initiate`

Inicia o fluxo OAuth do Google Calendar.

**Permissões Necessárias:**
- `settings:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
{
  "authUrl": "https://accounts.google.com/o/oauth2/auth?client_id=...&redirect_uri=...&scope=..."
}
```

---

### 7. Callback OAuth Google Calendar

**POST** `/api/integrations/google_calendar/oauth/callback`

Completa o fluxo OAuth do Google Calendar.

**Permissões Necessárias:**
- `settings:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "code": "4/0AeanR..."
}
```

**Response 200:**
```json
{
  "id": 3,
  "type": "google_calendar",
  "name": "Google Calendar",
  "status": "connected",
  "config": {
    "email": "usuario@exemplo.com",
    "calendarId": "primary"
  },
  "tenantId": 1,
  "updatedAt": "2024-01-03T00:00:00Z"
}
```

---

## Configurações por Tipo

### WhatsApp
- `token`: Token de acesso da API
- `phoneNumber`: Número no formato internacional
- `apiUrl`: URL da API (opcional)

### SMTP
- `host`: Host do servidor SMTP
- `port`: Porta (ex: 587, 465)
- `username`: Usuário de autenticação
- `password`: Senha
- `secure`: SSL/TLS (boolean)
- `fromEmail`: E-mail remetente
- `fromName`: Nome remetente (opcional)

### Google Calendar
- `accessToken`: Token de acesso OAuth
- `refreshToken`: Token de refresh
- `email`: E-mail da conta conectada
- `calendarId`: ID do calendário (geralmente "primary")

---

## Códigos de Erro

### 400 Bad Request
- Tipo de integração inválido
- Configuração inválida
- Dados obrigatórios ausentes

### 401 Unauthorized
- Token ausente ou inválido

### 403 Forbidden
- Usuário não tem permissão

### 404 Not Found
- Integração não encontrada

### 500 Internal Server Error
- Erro ao testar conexão
- Erro no OAuth
- Erro interno do servidor
