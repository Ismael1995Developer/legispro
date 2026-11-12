# Regras de Negócio - CRM

## Visão Geral

Documentação das regras de negócio, validações e fluxos do módulo CRM.

## Regras de Leads

### Criação de Lead

1. **Nome obrigatório**: O campo `name` é obrigatório e deve ter no mínimo 2 caracteres.
2. **Email válido**: Se fornecido, o email deve ser válido (formato correto).
3. **Telefone válido**: Se fornecido, o telefone deve seguir formato brasileiro.
4. **Status padrão**: Ao criar, o lead recebe status `novo` e pipelineStage `novo_lead`.
5. **Tenant obrigatório**: O lead é automaticamente associado ao `tenantId` do usuário autenticado.
6. **Valor estimado**: Deve ser positivo se fornecido.

### Atualização de Lead

1. **Permissões**: Apenas o responsável (`assignedTo`) ou usuários com permissão `ADMIN` podem editar.
2. **Status e Pipeline**: Ao atualizar `pipelineStage`, o `status` é automaticamente atualizado:
   - `novo_lead` → `novo`
   - `em_contato` → `em_contato`
   - `proposta_enviada` → `proposta`
   - `negociacao` → `negociacao`
   - `fechado` → `fechado`
   - `perdido` → `perdido`
3. **Histórico**: Mudanças de status devem ser registradas (opcional, para auditoria).

### Conversão de Lead em Cliente

1. **Status obrigatório**: Lead deve estar em status `fechado` ou `negociacao` para conversão.
2. **Dados do cliente**: Todos os dados do lead são copiados para o cliente.
3. **Processo opcional**: Pode ser criado um processo automaticamente durante a conversão.
4. **Lead arquivado**: Após conversão, o lead pode ser marcado como convertido (não excluído).

### Exclusão de Lead

1. **Permissões**: Apenas `ADMIN` ou `TENANT_ADMIN` podem excluir leads.
2. **Leads com atendimentos**: Leads com atendimentos registrados não podem ser excluídos (soft delete recomendado).
3. **Confirmação**: Requer confirmação do usuário.

## Regras de Atendimentos

### Criação de Atendimento

1. **Lead obrigatório**: Deve estar associado a um lead existente.
2. **Data válida**: A data não pode ser futura (ou pode, dependendo da regra de negócio).
3. **Duração**: Se fornecida, deve ser positiva.
4. **Anotações obrigatórias**: Campo `notes` é obrigatório e deve ter no mínimo 10 caracteres.
5. **Usuário**: O atendimento é automaticamente associado ao usuário autenticado.

### Atualização de Lead após Atendimento

1. **Último contato**: O campo `lastContact` do lead é atualizado automaticamente.
2. **Próxima ação**: Se `nextActionDate` for fornecido, o campo `nextContact` do lead é atualizado.

## Regras de Retornos Agendados

### Criação de Retorno

1. **Lead obrigatório**: Deve estar associado a um lead existente.
2. **Data futura**: A data deve ser futura (não pode ser no passado).
3. **Status padrão**: Recebe status `pendente` automaticamente.
4. **Notificações**: Sistema deve notificar o usuário responsável antes do retorno (ex: 1 hora antes).

### Conclusão de Retorno

1. **Status**: Ao marcar como concluído, o status muda para `concluido`.
2. **Data de conclusão**: Campo `completedAt` é preenchido automaticamente.
3. **Atendimento automático**: Pode criar um atendimento automaticamente quando o retorno é concluído.

### Retornos Atrasados

1. **Identificação**: Retornos com `date` no passado e `status = pendente` são considerados atrasados.
2. **Alertas**: Sistema deve alertar sobre retornos atrasados.
3. **Priorização**: Retornos atrasados aparecem primeiro nas listagens.

## Regras de Automações

### Execução de Regras

1. **Regras ativas**: Apenas regras com `isActive = true` são executadas.
2. **Gatilhos**:
   - `stage_change`: Executado quando o lead muda de etapa no pipeline.
   - `status_change`: Executado quando o status do lead muda.
   - `time_elapsed`: Executado após X horas sem contato (verificado por job agendado).
   - `score_threshold`: Executado quando o score do lead atinge o threshold (verificado periodicamente).
3. **Ações**:
   - `send_message`: Envia mensagem via WhatsApp/Email usando template com variáveis.
   - `assign_user`: Atribui o lead para um usuário específico.
   - `update_status`: Atualiza o status do lead.
   - `create_task`: Cria uma tarefa para o usuário responsável.
4. **Variáveis em templates**: Suporta `{{nome}}`, `{{email}}`, `{{telefone}}`, `{{cidade}}`, etc.

### Validação de Regras

1. **Nome único**: Nome da regra deve ser único por tenant.
2. **Configuração válida**: `triggerConfig` e `actionConfig` devem ser válidos JSON.
3. **Permissões**: Apenas `ADMIN` ou `TENANT_ADMIN` podem criar/editar regras.

## Regras de Score e Comportamento

### Cálculo de Score

1. **Fatores considerados**:
   - Tempo no site
   - Cliques em CTA
   - Número de visitas
   - Páginas visitadas
   - Origem do lead
   - Interações (atendimentos, retornos)
2. **Níveis**:
   - `quente`: Score >= 70
   - `morno`: Score >= 40 e < 70
   - `frio`: Score < 40
3. **Atualização**: Score é recalculado quando:
   - Novo comportamento é registrado
   - Lead muda de etapa
   - Novo atendimento é criado

### Dados de Comportamento

1. **Origem**: Dados vêm de API externa de tracking/analytics (mock inicialmente).
2. **Armazenamento**: Comportamento não é armazenado no banco, apenas calculado sob demanda.
3. **Cache**: Score pode ser cacheado por 1 hora para performance.

## Regras de Permissões

### Acesso a Leads

- **GLOBAL_ADMIN**: Acesso a todos os leads de todos os tenants.
- **TENANT_ADMIN**: Acesso a todos os leads do próprio tenant.
- **ADMIN**: Acesso a todos os leads do próprio tenant.
- **LAWYER**: Acesso apenas aos leads atribuídos a ele (`assignedTo = userId`).
- **ASSISTANT**: Acesso aos leads atribuídos ao time (mesmo `assignedTo` ou sem atribuição).
- **INTERN**: Acesso somente leitura aos leads atribuídos ao time.

### Acesso a Atendimentos e Retornos

- Seguem as mesmas regras de leads (baseado no `leadId`).

## Validações Gerais

### Email

```typescript
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
if (email && !emailRegex.test(email)) {
  throw new BadRequestException('Email inválido');
}
```

### Telefone

```typescript
const phoneRegex = /^\(\d{2}\)\s?\d{4,5}-?\d{4}$/;
if (phone && !phoneRegex.test(phone)) {
  throw new BadRequestException('Telefone inválido');
}
```

### Valor Estimado

```typescript
if (estimatedValue && estimatedValue < 0) {
  throw new BadRequestException('Valor estimado deve ser positivo');
}
```

## Fluxos de Conversão

### Fluxo Padrão de Lead

```
Novo Lead → Em Contato → Proposta Enviada → Negociação → Fechado
                                    ↓
                                 Perdido
```

### Gatilhos de Automação

1. **Lead criado** (`novo_lead`):
   - Enviar mensagem de boas-vindas
   - Atribuir para usuário disponível

2. **Sem contato por 24h** (`time_elapsed: 24`):
   - Criar tarefa de retorno
   - Enviar lembrete para responsável

3. **Score >= 70** (`score_threshold: 70`):
   - Atribuir para usuário sênior
   - Priorizar na lista

4. **Mudança para "Negociação"**:
   - Notificar administrador
   - Criar processo preparatório

## Notificações

### Tipos de Notificação

1. **Retorno agendado**: 1 hora antes do horário
2. **Retorno atrasado**: Imediatamente quando detectado
3. **Lead quente**: Quando score atinge threshold
4. **Nova atribuição**: Quando lead é atribuído a um usuário

### Canais

- Email
- WhatsApp (via integração)
- Notificação in-app (futuro)

## Auditoria

### Campos de Auditoria

Todos os modelos incluem:
- `createdAt`: Data de criação
- `updatedAt`: Data da última atualização
- `userId`: Usuário que criou/atualizou (para alguns modelos)

### Logs de Ações Importantes

Registrar em log (opcional):
- Criação de lead
- Conversão de lead
- Mudança de status/etapa
- Exclusão de lead
- Execução de automação
