# Integração Banco de Dados - Modelos de Documentos

## Estrutura de Dados (Prisma Schema)

### Model DocumentModel

```prisma
model DocumentModel {
  id        Int      @id @default(autoincrement())
  name      String
  area      String   // trabalhista, civil, familia, criminal, tributario, empresarial, outros
  content   String   @db.Text // HTML do editor
  variables String[] // Array de variáveis extraídas do conteúdo
  category  String?
  tags      String[] // Array de tags
  isActive  Boolean  @default(true)
  tenantId  Int
  tenant    Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([tenantId])
  @@index([area])
  @@index([isActive])
  @@map("document_models")
}
```

---

## Queries Prisma Necessárias

### 1. Listar Modelos com Filtros

```typescript
async listModels(filters: DocumentModelFilters, tenantId: number) {
  const where: any = {
    tenantId,
  };

  if (filters.area) {
    where.area = filters.area;
  }

  if (filters.category) {
    where.category = filters.category;
  }

  if (filters.is_active !== undefined) {
    where.isActive = filters.is_active;
  }

  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search, mode: 'insensitive' } },
      { content: { contains: filters.search, mode: 'insensitive' } },
    ];
  }

  const [models, total] = await Promise.all([
    prisma.documentModel.findMany({
      where,
      skip: (filters.page - 1) * (filters.limit || 20),
      take: filters.limit || 20,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.documentModel.count({ where }),
  ]);

  return { models, total, page: filters.page || 1, limit: filters.limit || 20 };
}
```

### 2. Criar Modelo com Extração de Variáveis

```typescript
async createModel(data: CreateDocumentModelDto, tenantId: number) {
  // Extrair variáveis do conteúdo
  const variableRegex = /\{\{(\w+)\}\}/g;
  const variables: string[] = [];
  let match;

  while ((match = variableRegex.exec(data.content)) !== null) {
    if (!variables.includes(match[1])) {
      variables.push(match[1]);
    }
  }

  const model = await prisma.documentModel.create({
    data: {
      name: data.name,
      area: data.area,
      content: data.content,
      variables,
      category: data.category,
      tags: data.tags || [],
      isActive: data.isActive ?? true,
      tenantId,
    },
  });

  return model;
}
```

### 3. Atualizar Modelo

```typescript
async updateModel(id: number, data: UpdateDocumentModelDto, tenantId: number) {
  // Re-extrair variáveis se conteúdo mudou
  let variables = undefined;
  if (data.content) {
    const variableRegex = /\{\{(\w+)\}\}/g;
    const extracted: string[] = [];
    let match;

    while ((match = variableRegex.exec(data.content)) !== null) {
      if (!extracted.includes(match[1])) {
        extracted.push(match[1]);
      }
    }
    variables = extracted;
  }

  const updateData: any = { ...data };
  if (variables) {
    updateData.variables = variables;
  }

  const model = await prisma.documentModel.update({
    where: { id, tenantId },
    data: updateData,
  });

  return model;
}
```

### 4. Duplicar Modelo

```typescript
async duplicateModel(id: number, newName: string, tenantId: number) {
  const original = await prisma.documentModel.findFirst({
    where: { id, tenantId },
  });

  if (!original) {
    throw new NotFoundException('Modelo não encontrado');
  }

  const duplicated = await prisma.documentModel.create({
    data: {
      name: newName,
      area: original.area,
      content: original.content,
      variables: original.variables,
      category: original.category,
      tags: original.tags,
      isActive: false, // Duplicado inativo por padrão
      tenantId,
    },
  });

  return duplicated;
}
```

---

## Extração de Variáveis

### Função Utilitária

```typescript
function extractVariables(content: string): string[] {
  const variableRegex = /\{\{(\w+)\}\}/g;
  const variables: string[] = [];
  let match;

  while ((match = variableRegex.exec(content)) !== null) {
    const variable = match[1];
    if (!variables.includes(variable)) {
      variables.push(variable);
    }
  }

  return variables;
}
```

---

## Validações

### Variáveis Válidas

```typescript
const VALID_VARIABLES = [
  'nome_cliente', 'cpf', 'rg', 'endereco',
  'numero_processo', 'vara', 'comarca',
  'nome_advogado', 'oab',
  'data_atual', 'hora_atual', 'nome_escritorio',
  // ... todas as variáveis válidas
];

function validateVariables(variables: string[]): boolean {
  return variables.every((v) => VALID_VARIABLES.includes(v));
}
```

---

## Índices Recomendados

```prisma
@@index([tenantId])
@@index([area])
@@index([isActive])
@@index([category])
@@index([tenantId, area, isActive]) // Índice composto para queries comuns
```
