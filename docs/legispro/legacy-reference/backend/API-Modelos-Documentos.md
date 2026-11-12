# API - Modelos de Documentos

## Visão Geral

Este documento especifica todas as APIs necessárias para o módulo de gerenciamento de modelos de documentos do sistema LegisPro.

**Base URL**: `/api`

**Autenticação**: Todas as rotas requerem autenticação via Bearer Token (JWT).

**Multi-tenancy**: Todas as rotas devem filtrar por `tenantId` do usuário autenticado, exceto para `GLOBAL_ADMIN`.

---

## Endpoints

### 1. Listar Modelos

**GET** `/api/models`

Lista todos os modelos de documentos do tenant com filtros opcionais.

**Query Parameters:**
- `area` (opcional): Filtrar por área jurídica (trabalhista, civil, familia, criminal, tributario, empresarial, outros)
- `category` (opcional): Filtrar por categoria
- `search` (opcional): Buscar por nome ou conteúdo
- `is_active` (opcional): Filtrar por status (true/false)
- `page` (opcional): Número da página (padrão: 1)
- `limit` (opcional): Itens por página (padrão: 20)

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
{
  "models": [
    {
      "id": 1,
      "name": "Petição Inicial - Trabalhista",
      "area": "trabalhista",
      "content": "<p>Conteúdo HTML do modelo...</p>",
      "variables": ["nome_cliente", "cpf", "numero_processo"],
      "category": "Petições",
      "tags": ["trabalhista", "inicial"],
      "isActive": true,
      "tenantId": 1,
      "createdAt": "2024-01-01T00:00:00Z",
      "updatedAt": "2024-01-01T00:00:00Z"
    }
  ],
  "total": 50,
  "page": 1,
  "limit": 20
}
```

---

### 2. Buscar Modelo por ID

**GET** `/api/models/:id`

Retorna os detalhes completos de um modelo específico.

**Permissões Necessárias:**
- `settings:view` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
{
  "id": 1,
  "name": "Petição Inicial - Trabalhista",
  "area": "trabalhista",
  "content": "<p>Conteúdo HTML completo...</p>",
  "variables": ["nome_cliente", "cpf"],
  "category": "Petições",
  "tags": ["trabalhista", "inicial"],
  "isActive": true,
  "tenantId": 1,
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
}
```

---

### 3. Criar Modelo

**POST** `/api/models`

Cria um novo modelo de documento.

**Permissões Necessárias:**
- `settings:create` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Petição Inicial - Civil",
  "area": "civil",
  "content": "<p>Conteúdo HTML do modelo...</p>",
  "category": "Petições",
  "tags": ["civil", "inicial"],
  "isActive": true
}
```

**Validações:**
- Nome é obrigatório
- Área deve ser válida
- Conteúdo é obrigatório
- Variáveis são extraídas automaticamente do conteúdo (formato `{{variavel}}`)

**Response 201:**
```json
{
  "id": 2,
  "name": "Petição Inicial - Civil",
  "area": "civil",
  "content": "<p>Conteúdo HTML do modelo...</p>",
  "variables": ["nome_cliente"],
  "category": "Petições",
  "tags": ["civil", "inicial"],
  "isActive": true,
  "tenantId": 1,
  "createdAt": "2024-01-02T00:00:00Z",
  "updatedAt": "2024-01-02T00:00:00Z"
}
```

---

### 4. Atualizar Modelo

**PUT** `/api/models/:id`

Atualiza um modelo existente.

**Permissões Necessárias:**
- `settings:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Petição Inicial - Civil (Atualizada)",
  "content": "<p>Novo conteúdo...</p>",
  "category": "Petições Iniciais",
  "tags": ["civil", "inicial", "atualizado"]
}
```

**Response 200:**
```json
{
  "id": 2,
  "name": "Petição Inicial - Civil (Atualizada)",
  "area": "civil",
  "content": "<p>Novo conteúdo...</p>",
  "variables": ["nome_cliente", "cpf"],
  "updatedAt": "2024-01-03T00:00:00Z"
}
```

---

### 5. Excluir Modelo

**DELETE** `/api/models/:id`

Exclui um modelo de documento.

**Permissões Necessárias:**
- `settings:delete` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 204:** (No Content)

---

### 6. Duplicar Modelo

**POST** `/api/models/:id/duplicate`

Duplica um modelo existente com um novo nome.

**Permissões Necessárias:**
- `settings:create` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body:**
```json
{
  "name": "Petição Inicial - Trabalhista (Cópia)"
}
```

**Response 201:**
```json
{
  "id": 3,
  "name": "Petição Inicial - Trabalhista (Cópia)",
  "area": "trabalhista",
  "content": "<p>Conteúdo copiado...</p>",
  "variables": ["nome_cliente", "cpf"],
  "isActive": true,
  "tenantId": 1,
  "createdAt": "2024-01-04T00:00:00Z"
}
```

---

### 7. Ativar/Desativar Modelo

**PUT** `/api/models/:id/toggle-active`

Ativa ou desativa um modelo.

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

### 8. Listar Variáveis Disponíveis

**GET** `/api/models/variables`

Retorna lista de todas as variáveis disponíveis para uso em modelos.

**Permissões Necessárias:**
- Autenticação básica

**Response 200:**
```json
[
  {
    "key": "nome_cliente",
    "label": "Nome do Cliente",
    "description": "Nome completo do cliente",
    "category": "client",
    "example": "João Silva"
  },
  {
    "key": "cpf",
    "label": "CPF",
    "description": "CPF do cliente",
    "category": "client",
    "example": "123.456.789-00"
  }
]
```

---

## Extração de Variáveis

O backend deve extrair automaticamente as variáveis do conteúdo do modelo ao salvar. Variáveis são identificadas pelo padrão `{{variavel}}`.

**Exemplo:**
- Conteúdo: `"Olá {{nome_cliente}}, seu CPF é {{cpf}}"`
- Variáveis extraídas: `["nome_cliente", "cpf"]`

---

## Códigos de Erro

### 400 Bad Request
- Dados inválidos na requisição
- Área jurídica inválida
- Variáveis inválidas no conteúdo

### 401 Unauthorized
- Token ausente ou inválido

### 403 Forbidden
- Usuário não tem permissão para a operação

### 404 Not Found
- Modelo não encontrado

### 500 Internal Server Error
- Erro interno do servidor
