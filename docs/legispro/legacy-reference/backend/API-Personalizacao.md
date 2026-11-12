# API - Personalização (Branding)

## Visão Geral

Este documento especifica todas as APIs necessárias para o módulo de personalização visual (branding) do sistema LegisPro.

**Base URL**: `/api`

**Autenticação**: Todas as rotas requerem autenticação via Bearer Token (JWT).

**Multi-tenancy**: Cada tenant possui suas próprias configurações de branding.

---

## Endpoints

### 1. Obter Configurações de Branding

**GET** `/api/branding`

Retorna as configurações de branding do tenant atual.

**Permissões Necessárias:**
- Autenticação básica (qualquer usuário do tenant)

**Response 200:**
```json
{
  "id": 1,
  "tenantId": 1,
  "logoUrl": "https://storage.example.com/logos/tenant1.png",
  "primaryColor": "#1e40af",
  "secondaryColor": "#7c3aed",
  "officeName": "Escritório Jurídico Exemplo",
  "officeAddress": "Av. Exemplo, 456 - São Paulo/SP",
  "officePhone": "(11) 3333-3333",
  "officeEmail": "contato@escritorio.com",
  "officeCnpj": "12.345.678/0001-90",
  "oabNumber": "123456",
  "theme": "light",
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
}
```

**Nota**: Se não houver configurações, retornar valores padrão ou criar registro automaticamente.

---

### 2. Atualizar Configurações de Branding

**PUT** `/api/branding`

Atualiza as configurações de branding do tenant.

**Permissões Necessárias:**
- `settings:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Request Body (multipart/form-data):**
```
logo: File (opcional)
primaryColor: string
secondaryColor: string
officeName: string
officeAddress: string (opcional)
officePhone: string (opcional)
officeEmail: string (opcional)
officeCnpj: string (opcional)
oabNumber: string (opcional)
theme: 'light' | 'dark' | 'auto'
```

**Validações:**
- `officeName` é obrigatório
- `primaryColor` e `secondaryColor` devem ser hex válidos (#RRGGBB)
- `theme` deve ser: 'light', 'dark' ou 'auto'
- Se `logo` for fornecido:
  - Formato: PNG, JPG ou SVG
  - Tamanho máximo: 2MB
  - Upload para storage (S3, Cloudinary, etc.)

**Response 200:**
```json
{
  "id": 1,
  "tenantId": 1,
  "logoUrl": "https://storage.example.com/logos/tenant1-updated.png",
  "primaryColor": "#1e40af",
  "secondaryColor": "#7c3aed",
  "officeName": "Escritório Jurídico Exemplo Atualizado",
  "theme": "dark",
  "updatedAt": "2024-01-02T00:00:00Z"
}
```

---

### 3. Remover Logo

**DELETE** `/api/branding/logo`

Remove o logo do tenant.

**Permissões Necessárias:**
- `settings:update` OU role `TENANT_ADMIN` OU role `GLOBAL_ADMIN`

**Response 200:**
```json
{
  "message": "Logo removido com sucesso",
  "logoUrl": null
}
```

---

## Estrutura de Dados

### BrandingSettings (Prisma)

```prisma
model BrandingSettings {
  id            Int      @id @default(autoincrement())
  tenantId      Int      @unique
  tenant        Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  logoUrl       String?
  primaryColor  String   @default("#1e40af")
  secondaryColor String  @default("#7c3aed")
  officeName    String
  officeAddress String?
  officePhone   String?
  officeEmail   String?
  officeCnpj    String?
  oabNumber     String?
  theme         String   @default("light") // light, dark, auto
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  @@index([tenantId])
  @@map("branding_settings")
}
```

---

## Upload de Logo

### Processo
1. Receber arquivo via multipart/form-data
2. Validar formato e tamanho
3. Gerar nome único (ex: `tenant-{tenantId}-{timestamp}.png`)
4. Upload para storage (S3, Cloudinary, etc.)
5. Salvar URL no banco
6. Se houver logo anterior, deletar do storage

### Storage Recomendado
- **Desenvolvimento**: Sistema de arquivos local
- **Produção**: AWS S3, Cloudinary, ou similar

---

## Aplicação de Tema

### CSS Variables
O frontend aplica as cores via CSS Variables:
```css
:root {
  --color-primary: #1e40af;
  --color-secondary: #7c3aed;
}
```

### Tema Dark/Light
- `light`: Tema claro (padrão)
- `dark`: Tema escuro
- `auto`: Detecta preferência do sistema

---

## Códigos de Erro

### 400 Bad Request
- Dados inválidos
- Cores hex inválidas
- Tema inválido
- Logo com formato/tamanho inválido

### 401 Unauthorized
- Token ausente ou inválido

### 403 Forbidden
- Usuário não tem permissão

### 413 Payload Too Large
- Logo muito grande (> 2MB)

### 500 Internal Server Error
- Erro no upload
- Erro interno do servidor

---

## Notas de Implementação

1. **Criação Automática**: Se não houver configurações ao buscar, criar com valores padrão
2. **Validação de Cores**: Validar formato hex (#RRGGBB ou #RGB)
3. **Upload de Logo**: Usar biblioteca como `multer` (Node.js) ou `@nestjs/platform-express`
4. **Cache**: Considerar cache das configurações (Redis) para melhor performance
5. **CDN**: Logo deve ser servido via CDN para melhor performance
