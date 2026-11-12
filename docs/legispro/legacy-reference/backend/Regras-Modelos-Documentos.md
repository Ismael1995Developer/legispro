# Regras de Negócio - Modelos de Documentos

## Visão Geral

Este documento descreve todas as regras de negócio, validações e casos especiais para o módulo de modelos de documentos.

---

## Regras de Acesso

### Quem Pode Gerenciar Modelos

1. **GLOBAL_ADMIN**
   - Pode gerenciar modelos de todos os tenants
   - Não precisa de permissões específicas

2. **TENANT_ADMIN**
   - Pode gerenciar modelos apenas do seu tenant
   - Não precisa de permissões específicas

3. **ADMIN (role admin)**
   - Pode gerenciar modelos se tiver permissão `settings:*`
   - Filtro automático por `tenantId`

4. **Outros Roles**
   - Precisam de permissões específicas (`settings:view`, `settings:create`, etc.)
   - Filtro automático por `tenantId`

---

## Validações de Negócio

### 1. Nome Único por Tenant

**Regra**: Cada nome de modelo deve ser único dentro de um tenant.

**Validação:**
```typescript
const existing = await prisma.documentModel.findFirst({
  where: {
    name: data.name,
    tenantId: currentUser.tenantId,
    id: { not: modelId }, // Excluir próprio modelo na atualização
  },
});

if (existing) {
  throw new ConflictException('Nome do modelo já está em uso neste tenant');
}
```

---

### 2. Extração Automática de Variáveis

**Regra**: Variáveis são extraídas automaticamente do conteúdo ao salvar.

**Processo:**
1. Buscar padrão `{{variavel}}` no conteúdo
2. Extrair todas as variáveis únicas
3. Validar se variáveis são válidas (opcional)
4. Salvar array de variáveis

**Exemplo:**
- Conteúdo: `"Olá {{nome_cliente}}, seu CPF é {{cpf}} e o processo é {{numero_processo}}"`
- Variáveis extraídas: `["nome_cliente", "cpf", "numero_processo"]`

---

### 3. Validação de Variáveis

**Regra**: Variáveis devem seguir o padrão `{{variavel}}` e usar apenas caracteres alfanuméricos e underscore.

**Validação:**
```typescript
function validateVariableSyntax(variable: string): boolean {
  return /^[a-z][a-z0-9_]*$/.test(variable);
}
```

**Variáveis Válidas:**
- `{{nome_cliente}}` ✅
- `{{cpf}}` ✅
- `{{numero_processo}}` ✅

**Variáveis Inválidas:**
- `{{nome-cliente}}` ❌ (hífen não permitido)
- `{{123variavel}}` ❌ (não pode começar com número)
- `{{variavel com espaço}}` ❌ (espaços não permitidos)

---

### 4. Área Jurídica Válida

**Regra**: Área jurídica deve ser uma das opções válidas.

**Validação:**
```typescript
const VALID_AREAS = [
  'trabalhista',
  'civil',
  'familia',
  'criminal',
  'tributario',
  'empresarial',
  'outros',
];

if (!VALID_AREAS.includes(data.area)) {
  throw new BadRequestException('Área jurídica inválida');
}
```

---

### 5. Conteúdo Não Vazio

**Regra**: Conteúdo do modelo não pode estar vazio.

**Validação:**
```typescript
if (!data.content || data.content.trim().length === 0) {
  throw new BadRequestException('Conteúdo do modelo é obrigatório');
}
```

---

### 6. Duplicação de Modelo

**Regra**: Ao duplicar, o novo modelo deve:
- Ter nome diferente do original
- Estar inativo por padrão
- Manter todas as propriedades do original (exceto nome e status)

**Validação:**
```typescript
// Verificar se nome já existe
const existing = await prisma.documentModel.findFirst({
  where: {
    name: newName,
    tenantId,
  },
});

if (existing) {
  throw new ConflictException('Já existe um modelo com este nome');
}
```

---

## Organização

### Categorias

**Regra**: Categorias são livres (texto livre), mas recomenda-se padronizar:
- Petições
- Contratos
- Procurações
- Ofícios
- Outros

### Tags

**Regra**: Tags são opcionais e múltiplas. Usadas para busca e organização.

**Validação:**
- Máximo 10 tags por modelo
- Cada tag: máximo 50 caracteres
- Tags são case-insensitive (normalizar para lowercase)

---

## Performance

### Limite de Tamanho

**Regra**: Conteúdo do modelo limitado a 1MB para evitar problemas de performance.

**Validação:**
```typescript
if (data.content.length > 1024 * 1024) {
  throw new BadRequestException('Conteúdo do modelo muito grande. Máximo 1MB.');
}
```

---

## Auditoria

### Operações Auditadas

1. Criação de modelo
2. Atualização de modelo
3. Exclusão de modelo
4. Duplicação de modelo
5. Ativação/desativação

### Dados de Auditoria

- `userId`: ID do usuário que realizou a ação
- `action`: Tipo de ação (CREATE_MODEL, UPDATE_MODEL, etc.)
- `modelId`: ID do modelo afetado
- `changes`: Campos alterados (antes/depois)
- `timestamp`: Data e hora

---

## Segurança

### Sanitização de HTML

**Regra**: Conteúdo HTML deve ser sanitizado para prevenir XSS.

**Implementação:**
```typescript
import DOMPurify from 'isomorphic-dompurify';

function sanitizeContent(content: string): string {
  return DOMPurify.sanitize(content, {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'u', 'ul', 'ol', 'li', 'h1', 'h2', 'h3'],
    ALLOWED_ATTR: [],
  });
}
```

---

## Casos Especiais

### Modelo Inativo

**Regra**: Modelos inativos não aparecem em listagens padrão, mas podem ser visualizados por administradores.

**Implementação:**
```typescript
// Filtro padrão: apenas ativos
const where = {
  tenantId,
  isActive: true, // Por padrão
};

// Administradores podem ver inativos
if (user.role === 'TENANT_ADMIN' || user.role === 'GLOBAL_ADMIN') {
  delete where.isActive; // Remover filtro
}
```

---

## Migração de Dados

### Migração de Modelos Legados

Se houver modelos em formato antigo, criar script de migração:

```typescript
async migrateLegacyModels() {
  const legacyModels = await prisma.legacyDocumentModel.findMany();

  for (const legacy of legacyModels) {
    // Extrair variáveis
    const variables = extractVariables(legacy.content);

    // Criar novo modelo
    await prisma.documentModel.create({
      data: {
        name: legacy.name,
        area: legacy.area || 'outros',
        content: legacy.content,
        variables,
        tenantId: legacy.tenantId,
        isActive: legacy.active,
        createdAt: legacy.createdAt,
      },
    });
  }
}
```
