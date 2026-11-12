# API Financeiro - Documentação Backend

## Visão Geral

Documentação completa para implementação do backend do módulo financeiro, incluindo todos os endpoints necessários, estrutura de dados, regras de negócio e integração com banco de dados.

## Estrutura de Endpoints

### Base URL
```
/api/finance
```

---

## 1. Honorários Contratados

### GET /api/finance/contracted-fees
Lista honorários contratados com filtros opcionais.

**Query Parameters:**
- `clientId` (number, optional): Filtrar por cliente
- `processId` (number, optional): Filtrar por processo
- `status` (string, optional): 'ativo' | 'finalizado' | 'inadimplente'
- `contractType` (string, optional): 'fixed' | 'percentage'
- `periodStart` (string, optional): Data inicial (YYYY-MM-DD)
- `periodEnd` (string, optional): Data final (YYYY-MM-DD)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "clientId": 1,
      "clientName": "João Silva",
      "processId": 1,
      "processNumber": "0000123-45.2023.8.26.0100",
      "contractType": "fixed",
      "value": 5000,
      "percentage": null,
      "installments": 5,
      "status": "ativo",
      "receivedValue": 2000,
      "pendingValue": 3000,
      "startDate": "2024-01-15",
      "notes": "Contrato de honorários fixos",
      "createdAt": "2024-01-15T10:00:00Z",
      "updatedAt": "2024-01-15T10:00:00Z",
      "tenantId": "uuid"
    }
  ]
}
```

### GET /api/finance/contracted-fees/:id
Busca um honorário contratado por ID.

**Response:**
```json
{
  "success": true,
  "data": { /* ContractedFee object */ }
}
```

### POST /api/finance/contracted-fees
Cria um novo honorário contratado.

**Request Body:**
```json
{
  "clientId": 1,
  "processId": 1,
  "contractType": "fixed",
  "value": 5000,
  "percentage": null,
  "installments": 5,
  "startDate": "2024-01-15",
  "notes": "Observações"
}
```

**Validações:**
- `clientId` e `processId` devem existir
- Se `contractType === 'percentage'`, `percentage` é obrigatório
- `value` deve ser > 0
- `installments` deve ser entre 1 e 360

### PUT /api/finance/contracted-fees/:id
Atualiza um honorário contratado.

**Request Body:** (mesmo formato do POST, campos opcionais)

### DELETE /api/finance/contracted-fees/:id
Exclui um honorário contratado.

**Validações:**
- Não pode excluir se houver pagamentos registrados

### PATCH /api/finance/contracted-fees/:id/status
Atualiza o status de um honorário.

**Request Body:**
```json
{
  "status": "ativo" | "finalizado" | "inadimplente"
}
```

---

## 2. Honorários Sucumbenciais

### GET /api/finance/sucumbencial-fees
Lista honorários sucumbenciais.

**Query Parameters:**
- `processId` (number, optional)
- `status` (string, optional): 'estimado' | 'pendente' | 'recebido'
- `periodStart` (string, optional)
- `periodEnd` (string, optional)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "processId": 1,
      "processNumber": "0000123-45.2023.8.26.0100",
      "clientId": 1,
      "clientName": "João Silva",
      "condemnationValue": 50000,
      "percentage": 10,
      "estimatedValue": 5000,
      "receivedValue": 0,
      "status": "estimado",
      "expectedDate": "2024-06-01",
      "receivedDate": null,
      "notes": "Aguardando sentença",
      "createdAt": "2024-01-15T10:00:00Z",
      "updatedAt": "2024-01-15T10:00:00Z",
      "tenantId": "uuid"
    }
  ]
}
```

### POST /api/finance/sucumbencial-fees
Cria um novo honorário sucumbencial.

**Request Body:**
```json
{
  "processId": 1,
  "condemnationValue": 50000,
  "percentage": 10,
  "expectedDate": "2024-06-01",
  "notes": "Observações"
}
```

**Validações:**
- `estimatedValue` é calculado automaticamente: `condemnationValue * (percentage / 100)`
- `percentage` deve estar entre 0 e 100

### PUT /api/finance/sucumbencial-fees/:id
Atualiza um honorário sucumbencial.

### DELETE /api/finance/sucumbencial-fees/:id
Exclui um honorário sucumbencial.

### PATCH /api/finance/sucumbencial-fees/:id/receive
Registra o recebimento de um honorário sucumbencial.

**Request Body:**
```json
{
  "receivedValue": 5000,
  "receivedDate": "2024-06-15"
}
```

---

## 3. Contas a Receber

### GET /api/finance/receivables
Lista contas a receber.

**Query Parameters:**
- `clientId` (number, optional)
- `status` (string, optional): 'pago' | 'pendente' | 'atrasado'
- `category` (string, optional)
- `periodStart` (string, optional)
- `periodEnd` (string, optional)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "description": "Honorários - Processo 0000123-45",
      "clientId": 1,
      "clientName": "João Silva",
      "type": "honorario",
      "category": "Honorários Contratados",
      "value": 5000,
      "dueDate": "2024-03-15",
      "status": "pendente",
      "paymentMethod": null,
      "paidDate": null,
      "installments": [],
      "isInstallment": false,
      "notes": null,
      "createdAt": "2024-01-15T10:00:00Z",
      "updatedAt": "2024-01-15T10:00:00Z",
      "tenantId": "uuid"
    }
  ]
}
```

### POST /api/finance/receivables
Cria uma nova conta a receber.

**Request Body:**
```json
{
  "description": "Honorários - Processo 0000123-45",
  "clientId": 1,
  "type": "honorario",
  "category": "Honorários Contratados",
  "value": 5000,
  "dueDate": "2024-03-15",
  "isInstallment": false,
  "installmentsQuantity": 1,
  "paymentMethod": null,
  "notes": null
}
```

**Validações:**
- Se `isInstallment === true`, `installmentsQuantity` é obrigatório
- Parcelas são geradas automaticamente no backend
- Cada parcela deve ter `value = totalValue / installmentsQuantity` (ajustar última parcela se necessário)

### PUT /api/finance/receivables/:id
Atualiza uma conta a receber.

### DELETE /api/finance/receivables/:id
Exclui uma conta a receber.

**Validações:**
- Não pode excluir se houver parcelas pagas

### PATCH /api/finance/receivables/:id/pay
Registra o pagamento de uma conta a receber.

**Request Body:**
```json
{
  "paymentMethod": "pix",
  "paidDate": "2024-03-15"
}
```

### PATCH /api/finance/receivables/:id/installments/:installmentId/pay
Registra o pagamento de uma parcela específica.

---

## 4. Contas a Pagar

### GET /api/finance/payables
Lista contas a pagar.

**Query Parameters:**
- `supplier` (string, optional)
- `status` (string, optional): 'pago' | 'pendente' | 'atrasado'
- `category` (string, optional): 'rent' | 'software' | 'marketing' | 'utilities' | 'other'
- `periodStart` (string, optional)
- `periodEnd` (string, optional)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "description": "Aluguel do escritório",
      "supplier": "Imobiliária XYZ",
      "costCenter": "Operacional",
      "category": "rent",
      "value": 5000,
      "dueDate": "2024-03-01",
      "status": "pendente",
      "paymentMethod": null,
      "paidDate": null,
      "installments": [],
      "isInstallment": false,
      "invoiceNumber": "INV-001",
      "notes": null,
      "createdAt": "2024-01-15T10:00:00Z",
      "updatedAt": "2024-01-15T10:00:00Z",
      "tenantId": "uuid"
    }
  ]
}
```

### POST /api/finance/payables
Cria uma nova conta a pagar.

**Request Body:**
```json
{
  "description": "Aluguel do escritório",
  "supplier": "Imobiliária XYZ",
  "costCenter": "Operacional",
  "category": "rent",
  "value": 5000,
  "dueDate": "2024-03-01",
  "isInstallment": false,
  "installmentsQuantity": 1,
  "paymentMethod": null,
  "invoiceNumber": "INV-001",
  "notes": null
}
```

### PUT /api/finance/payables/:id
Atualiza uma conta a pagar.

### DELETE /api/finance/payables/:id
Exclui uma conta a pagar.

### PATCH /api/finance/payables/:id/pay
Registra o pagamento de uma conta a pagar.

---

## 5. Fluxo de Caixa

### GET /api/finance/cashflow
Obtém resumo do fluxo de caixa.

**Query Parameters:**
- `start` (string, required): Data inicial (YYYY-MM-DD)
- `end` (string, required): Data final (YYYY-MM-DD)

**Response:**
```json
{
  "success": true,
  "data": {
    "currentBalance": 50000,
    "totalEntradas": 100000,
    "totalSaidas": 50000,
    "entries": [
      {
        "month": "2024-01",
        "totalEntradas": 20000,
        "totalSaidas": 10000,
        "saldo": 10000
      }
    ],
    "projections": [
      {
        "month": "2024-07",
        "projectedEntradas": 25000,
        "projectedSaidas": 12000,
        "projectedSaldo": 13000,
        "confidence": "high"
      }
    ]
  }
}
```

**Lógica:**
- Agrega receivables e payables por mês
- Calcula projeções baseadas em histórico
- Considera apenas registros com `status === 'pago'`

---

## 6. Repasse a Parceiros

### GET /api/finance/partners
Lista parceiros cadastrados.

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "name": "Dr. Carlos Mendes",
      "email": "carlos@example.com",
      "document": "123.456.789-00",
      "phone": "(11) 98765-4321",
      "tenantId": "uuid"
    }
  ]
}
```

### POST /api/finance/partners
Cria um novo parceiro.

**Request Body:**
```json
{
  "name": "Dr. Carlos Mendes",
  "email": "carlos@example.com",
  "document": "123.456.789-00",
  "phone": "(11) 98765-4321"
}
```

### GET /api/finance/partner-shares
Lista repasses a parceiros.

**Query Parameters:**
- `partnerId` (string, optional)
- `processId` (number, optional)
- `status` (string, optional): 'pendente' | 'pago' | 'cancelado'

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "partnerId": "uuid",
      "partner": { /* Partner object */ },
      "processId": 1,
      "processNumber": "0000123-45.2023.8.26.0100",
      "shareType": "percentage",
      "percentage": 30,
      "fixedValue": null,
      "calculatedValue": 1500,
      "status": "pendente",
      "paymentDate": null,
      "notes": "Repasse de 30% sobre honorários",
      "createdAt": "2024-01-15T10:00:00Z",
      "updatedAt": "2024-01-15T10:00:00Z",
      "tenantId": "uuid"
    }
  ]
}
```

### POST /api/finance/partner-shares
Cria um novo repasse.

**Request Body:**
```json
{
  "partnerId": "uuid",
  "processId": 1,
  "shareType": "percentage",
  "percentage": 30,
  "fixedValue": null,
  "notes": "Observações"
}
```

**Validações:**
- Se `shareType === 'percentage'`, `percentage` é obrigatório
- Se `shareType === 'fixed'`, `fixedValue` é obrigatório
- `calculatedValue` é calculado automaticamente:
  - Se percentage: `baseValue * (percentage / 100)`
  - Se fixed: `fixedValue`
- `baseValue` vem do processo associado

### PATCH /api/finance/partner-shares/:id/pay
Registra o pagamento de um repasse.

**Request Body:**
```json
{
  "paymentDate": "2024-02-01"
}
```

---

## 7. Relatórios

### POST /api/finance/reports/generate
Gera um relatório financeiro.

**Request Body:**
```json
{
  "type": "revenue_period",
  "filters": {
    "period": {
      "start": "2024-01-01",
      "end": "2024-12-31"
    },
    "clientId": 1,
    "category": "Honorários Contratados"
  }
}
```

**Tipos de Relatório:**
- `revenue_period`: Receita por período (agrupa por mês)
- `revenue_action`: Receita por tipo de ação (honorário, acordo, outro)
- `expenses_category`: Despesas por categoria
- `delinquency`: Inadimplência (clientes com pagamentos atrasados)
- `revenue_forecast`: Previsão de receita (baseada em histórico)

**Response:**
```json
{
  "success": true,
  "data": {
    "type": "revenue_period",
    "title": "Receita por Período",
    "period": {
      "start": "2024-01-01",
      "end": "2024-12-31"
    },
    "summary": {
      "total": 150000,
      "count": 25,
      "average": 6000
    },
    "details": [
      {
        "label": "2024-01",
        "value": 20000,
        "percentage": 13.33
      }
    ],
    "chartData": [
      {
        "name": "2024-01",
        "value": 20000
      }
    ]
  }
}
```

### GET /api/finance/reports/export/:reportId/pdf
Exporta relatório em PDF (simulado no frontend, implementar no backend).

### GET /api/finance/reports/export/:reportId/csv
Exporta relatório em CSV (simulado no frontend, implementar no backend).

---

## Estrutura de Banco de Dados

### Tabela: ContractedFee
```sql
CREATE TABLE "ContractedFee" (
  "id" TEXT PRIMARY KEY,
  "clientId" INTEGER NOT NULL,
  "processId" INTEGER NOT NULL,
  "contractType" TEXT NOT NULL, -- 'fixed' | 'percentage'
  "value" DECIMAL(10,2) NOT NULL,
  "percentage" DECIMAL(5,2),
  "installments" INTEGER NOT NULL,
  "status" TEXT NOT NULL, -- 'ativo' | 'finalizado' | 'inadimplente'
  "receivedValue" DECIMAL(10,2) DEFAULT 0,
  "pendingValue" DECIMAL(10,2) DEFAULT 0,
  "startDate" DATE NOT NULL,
  "notes" TEXT,
  "tenantId" TEXT NOT NULL,
  "createdAt" TIMESTAMP NOT NULL,
  "updatedAt" TIMESTAMP NOT NULL,
  FOREIGN KEY ("clientId") REFERENCES "Client"("id"),
  FOREIGN KEY ("processId") REFERENCES "Process"("id")
);
```

### Tabela: SucumbencialFee
```sql
CREATE TABLE "SucumbencialFee" (
  "id" TEXT PRIMARY KEY,
  "processId" INTEGER NOT NULL,
  "clientId" INTEGER NOT NULL,
  "condemnationValue" DECIMAL(10,2) NOT NULL,
  "percentage" DECIMAL(5,2) NOT NULL,
  "estimatedValue" DECIMAL(10,2) NOT NULL,
  "receivedValue" DECIMAL(10,2) DEFAULT 0,
  "status" TEXT NOT NULL, -- 'estimado' | 'pendente' | 'recebido'
  "expectedDate" DATE,
  "receivedDate" DATE,
  "notes" TEXT,
  "tenantId" TEXT NOT NULL,
  "createdAt" TIMESTAMP NOT NULL,
  "updatedAt" TIMESTAMP NOT NULL,
  FOREIGN KEY ("processId") REFERENCES "Process"("id"),
  FOREIGN KEY ("clientId") REFERENCES "Client"("id")
);
```

### Tabela: Receivable
```sql
CREATE TABLE "Receivable" (
  "id" TEXT PRIMARY KEY,
  "description" TEXT NOT NULL,
  "clientId" INTEGER NOT NULL,
  "type" TEXT NOT NULL, -- 'honorario' | 'acordo' | 'outro'
  "category" TEXT NOT NULL,
  "value" DECIMAL(10,2) NOT NULL,
  "dueDate" DATE NOT NULL,
  "status" TEXT NOT NULL, -- 'pago' | 'pendente' | 'atrasado'
  "paymentMethod" TEXT, -- 'dinheiro' | 'pix' | 'transferencia' | 'boleto' | 'cartao'
  "paidDate" DATE,
  "isInstallment" BOOLEAN DEFAULT false,
  "notes" TEXT,
  "tenantId" TEXT NOT NULL,
  "createdAt" TIMESTAMP NOT NULL,
  "updatedAt" TIMESTAMP NOT NULL,
  FOREIGN KEY ("clientId") REFERENCES "Client"("id")
);
```

### Tabela: ReceivableInstallment
```sql
CREATE TABLE "ReceivableInstallment" (
  "id" TEXT PRIMARY KEY,
  "receivableId" TEXT NOT NULL,
  "number" INTEGER NOT NULL,
  "value" DECIMAL(10,2) NOT NULL,
  "dueDate" DATE NOT NULL,
  "status" TEXT NOT NULL, -- 'pago' | 'pendente' | 'atrasado'
  "paidDate" DATE,
  "paymentMethod" TEXT,
  FOREIGN KEY ("receivableId") REFERENCES "Receivable"("id") ON DELETE CASCADE
);
```

### Tabela: Payable
```sql
CREATE TABLE "Payable" (
  "id" TEXT PRIMARY KEY,
  "description" TEXT NOT NULL,
  "supplier" TEXT NOT NULL,
  "costCenter" TEXT,
  "category" TEXT NOT NULL, -- 'rent' | 'software' | 'marketing' | 'utilities' | 'other'
  "value" DECIMAL(10,2) NOT NULL,
  "dueDate" DATE NOT NULL,
  "status" TEXT NOT NULL, -- 'pago' | 'pendente' | 'atrasado'
  "paymentMethod" TEXT,
  "paidDate" DATE,
  "isInstallment" BOOLEAN DEFAULT false,
  "invoiceNumber" TEXT,
  "notes" TEXT,
  "tenantId" TEXT NOT NULL,
  "createdAt" TIMESTAMP NOT NULL,
  "updatedAt" TIMESTAMP NOT NULL
);
```

### Tabela: PayableInstallment
```sql
CREATE TABLE "PayableInstallment" (
  "id" TEXT PRIMARY KEY,
  "payableId" TEXT NOT NULL,
  "number" INTEGER NOT NULL,
  "value" DECIMAL(10,2) NOT NULL,
  "dueDate" DATE NOT NULL,
  "status" TEXT NOT NULL,
  "paidDate" DATE,
  "paymentMethod" TEXT,
  FOREIGN KEY ("payableId") REFERENCES "Payable"("id") ON DELETE CASCADE
);
```

### Tabela: Partner
```sql
CREATE TABLE "Partner" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "document" TEXT NOT NULL,
  "phone" TEXT,
  "tenantId" TEXT NOT NULL,
  "createdAt" TIMESTAMP NOT NULL,
  "updatedAt" TIMESTAMP NOT NULL
);
```

### Tabela: PartnerShare
```sql
CREATE TABLE "PartnerShare" (
  "id" TEXT PRIMARY KEY,
  "partnerId" TEXT NOT NULL,
  "processId" INTEGER NOT NULL,
  "shareType" TEXT NOT NULL, -- 'percentage' | 'fixed'
  "percentage" DECIMAL(5,2),
  "fixedValue" DECIMAL(10,2),
  "calculatedValue" DECIMAL(10,2) NOT NULL,
  "status" TEXT NOT NULL, -- 'pendente' | 'pago' | 'cancelado'
  "paymentDate" DATE,
  "notes" TEXT,
  "tenantId" TEXT NOT NULL,
  "createdAt" TIMESTAMP NOT NULL,
  "updatedAt" TIMESTAMP NOT NULL,
  FOREIGN KEY ("partnerId") REFERENCES "Partner"("id"),
  FOREIGN KEY ("processId") REFERENCES "Process"("id")
);
```

---

## Regras de Negócio

### Honorários Contratados

1. **Cálculo de Parcelas:**
   - Valor total dividido igualmente entre parcelas
   - Última parcela ajustada para compensar arredondamentos
   - Data de vencimento de cada parcela: `startDate + (parcela - 1) meses`

2. **Status:**
   - `ativo`: Contrato em vigor, com pagamentos pendentes
   - `finalizado`: Todos os pagamentos foram recebidos
   - `inadimplente`: Há pagamentos em atraso

3. **Atualização de Valores:**
   - `receivedValue`: Soma de todos os pagamentos recebidos
   - `pendingValue`: `value - receivedValue`
   - Atualizado automaticamente quando pagamentos são registrados

### Honorários Sucumbenciais

1. **Cálculo Automático:**
   - `estimatedValue = condemnationValue * (percentage / 100)`
   - Recalculado automaticamente quando `condemnationValue` ou `percentage` mudam

2. **Status:**
   - `estimado`: Valor calculado, aguardando recebimento
   - `pendente`: Data de previsão chegou, aguardando recebimento
   - `recebido`: Valor foi recebido

### Contas a Receber/Pagar

1. **Geração de Parcelas:**
   - Se `isInstallment === true`, gerar `installmentsQuantity` parcelas
   - Cada parcela: `value / installmentsQuantity`
   - Última parcela ajustada para compensar arredondamentos
   - Vencimento: `dueDate + (parcela - 1) meses`

2. **Status Automático:**
   - `pendente`: Data de vencimento no futuro
   - `atrasado`: Data de vencimento no passado e não pago
   - `pago`: Pagamento registrado

3. **Validações:**
   - Não pode excluir se houver parcelas pagas
   - Não pode alterar valor se houver parcelas pagas

### Fluxo de Caixa

1. **Agregação:**
   - Agrupa receivables e payables por mês (YYYY-MM)
   - Considera apenas registros com `status === 'pago'`
   - `totalEntradas`: Soma de receivables pagos
   - `totalSaidas`: Soma de payables pagos
   - `saldo`: `totalEntradas - totalSaidas`

2. **Projeções:**
   - Baseadas em média dos últimos 3 meses
   - Aplica tendência (último mês vs média)
   - Confiança diminui com o tempo:
     - `high`: Próximos 3 meses
     - `medium`: 4-6 meses
     - `low`: 7+ meses

### Repasse a Parceiros

1. **Cálculo:**
   - Se `shareType === 'percentage'`: `calculatedValue = baseValue * (percentage / 100)`
   - Se `shareType === 'fixed'`: `calculatedValue = fixedValue`
   - `baseValue` vem do processo associado (valor do contrato ou condenação)

2. **Validações:**
   - Soma de percentuais de repasses para um processo não pode exceder 100%
   - Não pode excluir se já foi pago

---

## Segurança e Multi-Tenancy

### Filtros Automáticos

Todos os endpoints devem filtrar automaticamente por `tenantId`:

```typescript
// Exemplo NestJS
@Get()
async list(@GetTenantId() tenantId: string) {
  return this.service.list({ tenantId });
}
```

### Permissões

- **GLOBAL_ADMIN**: Acesso a todos os tenants
- **TENANT_ADMIN**: Acesso completo ao seu tenant
- **ADMIN**: Acesso completo ao seu tenant
- **LAWYER**: Visualização e criação, edição limitada
- **ASSISTANT**: Apenas visualização
- **INTERN**: Apenas visualização

---

## Integração com Prisma

### Exemplo de Query

```typescript
// Listar honorários contratados
const fees = await prisma.contractedFee.findMany({
  where: {
    tenantId,
    ...filters,
  },
  include: {
    client: {
      select: { id: true, name: true },
    },
    process: {
      select: { id: true, number: true },
    },
  },
});
```

### Exemplo de Criação com Parcelas

```typescript
// Criar conta a receber com parcelas
const receivable = await prisma.receivable.create({
  data: {
    description,
    clientId,
    value,
    dueDate,
    isInstallment: true,
    tenantId,
    installments: {
      create: installments.map((inst, index) => ({
        number: index + 1,
        value: inst.value,
        dueDate: inst.dueDate,
        status: 'pendente',
      })),
    },
  },
  include: {
    installments: true,
  },
});
```

---

## Observações Importantes

1. **IDs**: Usar UUID para todos os IDs (preparado para multi-tenant)
2. **Valores Monetários**: Sempre usar `DECIMAL(10,2)` no banco
3. **Datas**: Usar formato ISO 8601 (YYYY-MM-DD)
4. **Cálculos**: Realizar no backend para garantir precisão
5. **Auditoria**: Registrar `createdAt` e `updatedAt` em todos os registros
6. **Soft Delete**: Considerar implementar soft delete para histórico
7. **Validações**: Sempre validar dados de entrada (class-validator)
8. **Transações**: Usar transações do Prisma para operações complexas (ex: criar recebível com parcelas)

---

## Próximos Passos

1. Criar módulos NestJS para cada submódulo
2. Implementar DTOs com class-validator
3. Criar serviços com lógica de negócio
4. Implementar controllers com endpoints
5. Adicionar guards de autenticação e autorização
6. Implementar filtros de tenantId automáticos
7. Criar testes unitários e de integração
8. Documentar com Swagger/OpenAPI
