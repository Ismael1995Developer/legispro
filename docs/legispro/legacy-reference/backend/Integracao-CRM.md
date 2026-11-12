# Integração Banco de Dados - CRM

## Visão Geral

Documentação da integração do módulo CRM com o banco de dados PostgreSQL usando Prisma ORM.

## Schema Prisma

### Model Lead

```prisma
model Lead {
  id                Int       @id @default(autoincrement())
  name              String
  email             String?
  phone             String?
  whatsapp          String?
  source            String    // website, google, facebook, referral, direct, other
  status            String    // novo, em_contato, proposta, negociacao, fechado, perdido
  pipelineStage     String?   // novo_lead, em_contato, proposta_enviada, negociacao, fechado, perdido
  estimatedValue    Decimal?  @db.Decimal(10, 2)
  city              String?
  legalActionType   String?
  notes             String?   @db.Text
  lastContact       DateTime?
  nextContact       DateTime?
  assignedTo        Int?
  assignedUser      User?     @relation("AssignedLeads", fields: [assignedTo], references: [id])
  tenantId          Int
  tenant            Tenant    @relation(fields: [tenantId], references: [id])
  attendances       Attendance[]
  followups         Followup[]
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt

  @@index([tenantId])
  @@index([status])
  @@index([source])
  @@index([assignedTo])
  @@index([pipelineStage])
  @@map("leads")
}
```

### Model Attendance

```prisma
model Attendance {
  id              Int       @id @default(autoincrement())
  leadId          Int
  lead            Lead      @relation(fields: [leadId], references: [id], onDelete: Cascade)
  type            String    // whatsapp, telefone, presencial, email, video
  date            DateTime
  duration        Int?      // em minutos
  notes           String    @db.Text
  nextAction      String?
  nextActionDate  DateTime?
  userId          Int
  user            User      @relation(fields: [userId], references: [id])
  tenantId        Int
  tenant          Tenant    @relation(fields: [tenantId], references: [id])
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  @@index([leadId])
  @@index([userId])
  @@index([tenantId])
  @@index([date])
  @@map("attendances")
}
```

### Model Followup

```prisma
model Followup {
  id          Int       @id @default(autoincrement())
  leadId      Int
  lead        Lead      @relation(fields: [leadId], references: [id], onDelete: Cascade)
  date        DateTime
  time        String?
  type        String    // whatsapp, telefone, presencial, email, video
  notes       String?   @db.Text
  status      String    @default("pendente") // pendente, concluido, cancelado
  userId      Int
  user        User      @relation(fields: [userId], references: [id])
  completedAt DateTime?
  tenantId    Int
  tenant      Tenant    @relation(fields: [tenantId], references: [id])
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  @@index([leadId])
  @@index([userId])
  @@index([tenantId])
  @@index([date])
  @@index([status])
  @@map("followups")
}
```

### Model AutomationRule

```prisma
model AutomationRule {
  id            Int       @id @default(autoincrement())
  name          String
  triggerType    String    // stage_change, status_change, time_elapsed, score_threshold
  triggerConfig Json      // Configuração específica do gatilho
  actionType     String    // send_message, assign_user, update_status, create_task
  actionConfig   Json      // Configuração específica da ação
  isActive       Boolean   @default(true)
  tenantId       Int
  tenant         Tenant    @relation(fields: [tenantId], references: [id])
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt

  @@index([tenantId])
  @@index([isActive])
  @@map("automation_rules")
}
```

## Relacionamentos

```
Tenant
  ├── Lead (1:N)
  │     ├── Attendance (1:N)
  │     └── Followup (1:N)
  ├── AutomationRule (1:N)
  └── User (1:N)
        ├── AssignedLeads (1:N)
        ├── Attendances (1:N)
        └── Followups (1:N)
```

## Queries Exemplo

### Listar Leads com Filtros

```typescript
const leads = await prisma.lead.findMany({
  where: {
    tenantId,
    ...(status && { status }),
    ...(source && { source }),
    ...(assignedTo && { assignedTo }),
    ...(search && {
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } },
      ],
    }),
  },
  include: {
    assignedUser: {
      select: {
        id: true,
        name: true,
        email: true,
      },
    },
  },
  orderBy: { createdAt: 'desc' },
  skip: (page - 1) * limit,
  take: limit,
});
```

### Buscar Lead com Comportamento e Score

```typescript
const lead = await prisma.lead.findUnique({
  where: { id: leadId, tenantId },
  include: {
    assignedUser: {
      select: {
        id: true,
        name: true,
        email: true,
      },
    },
    attendances: {
      orderBy: { date: 'desc' },
      take: 10,
    },
    followups: {
      orderBy: { date: 'asc' },
      where: { status: 'pendente' },
    },
  },
});

// Buscar comportamento de API externa (mock ou real)
const behavior = await behaviorApi.getLeadBehavior(leadId);
const score = await behaviorApi.calculateLeadScore(leadId, behavior);

return {
  ...lead,
  behavior,
  score,
};
```

### Criar Atendimento

```typescript
const attendance = await prisma.attendance.create({
  data: {
    leadId,
    type,
    date: new Date(date),
    duration,
    notes,
    nextAction,
    nextActionDate: nextActionDate ? new Date(nextActionDate) : null,
    userId: currentUser.id,
    tenantId: currentUser.tenantId,
  },
  include: {
    lead: {
      select: {
        id: true,
        name: true,
      },
    },
    user: {
      select: {
        id: true,
        name: true,
        email: true,
      },
    },
  },
});
```

### Atualizar Pipeline Stage (Drag and Drop)

```typescript
const lead = await prisma.lead.update({
  where: { id: leadId, tenantId },
  data: {
    pipelineStage: newStage,
    status: mapStageToStatus(newStage), // Função auxiliar
    updatedAt: new Date(),
  },
});
```

### Listar Retornos Atrasados

```typescript
const now = new Date();
const overdueFollowups = await prisma.followup.findMany({
  where: {
    tenantId,
    status: 'pendente',
    date: { lt: now },
  },
  include: {
    lead: {
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
      },
    },
    user: {
      select: {
        id: true,
        name: true,
      },
    },
  },
  orderBy: { date: 'asc' },
});
```

### Estatísticas de Leads

```typescript
const stats = await prisma.lead.groupBy({
  by: ['status'],
  where: { tenantId },
  _count: { id: true },
  _sum: { estimatedValue: true },
});

const total = await prisma.lead.count({ where: { tenantId } });
const fechados = await prisma.lead.count({
  where: { tenantId, status: 'fechado' },
});
const conversionRate = total > 0 ? (fechados / total) * 100 : 0;

return {
  total,
  novos: stats.find((s) => s.status === 'novo')?._count.id || 0,
  qualificados: stats.find((s) => s.status === 'em_contato')?._count.id || 0,
  fechados,
  perdidos: stats.find((s) => s.status === 'perdido')?._count.id || 0,
  conversion_rate: conversionRate,
  total_value: stats.reduce((sum, s) => sum + (s._sum.estimatedValue || 0), 0),
};
```

### Criar Regra de Automação

```typescript
const automation = await prisma.automationRule.create({
  data: {
    name,
    triggerType: trigger.type,
    triggerConfig: trigger,
    actionType: action.type,
    actionConfig: action,
    isActive: isActive ?? true,
    tenantId: currentUser.tenantId,
  },
});
```

## Índices

Os seguintes índices foram criados para otimizar as consultas:

- `leads`: `tenantId`, `status`, `source`, `assignedTo`, `pipelineStage`
- `attendances`: `leadId`, `userId`, `tenantId`, `date`
- `followups`: `leadId`, `userId`, `tenantId`, `date`, `status`
- `automation_rules`: `tenantId`, `isActive`

## Multi-Tenancy

Todos os modelos incluem `tenantId` e são automaticamente filtrados nas queries usando o `tenantId` do usuário autenticado. Exceção: `GLOBAL_ADMIN` pode acessar dados de todos os tenants.

## Soft Delete (Opcional)

Para implementar soft delete, adicione:

```prisma
model Lead {
  // ... outros campos
  deletedAt DateTime?
  
  @@index([deletedAt])
}
```

E filtre nas queries:

```typescript
where: {
  tenantId,
  deletedAt: null,
}
```
