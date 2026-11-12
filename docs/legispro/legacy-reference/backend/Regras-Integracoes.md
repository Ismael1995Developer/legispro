# Regras de Negócio - Integrações

## Visão Geral

Este documento descreve todas as regras de negócio, validações e casos especiais para o módulo de integrações externas.

---

## Regras de Acesso

### Quem Pode Gerenciar Integrações

1. **GLOBAL_ADMIN**
   - Pode gerenciar integrações de todos os tenants
   - Não precisa de permissões específicas

2. **TENANT_ADMIN**
   - Pode gerenciar integrações apenas do seu tenant
   - Não precisa de permissões específicas

3. **ADMIN (role admin)**
   - Pode gerenciar integrações se tiver permissão `settings:*`
   - Filtro automático por `tenantId`

4. **Outros Roles**
   - Podem visualizar integrações (qualquer usuário autenticado)
   - Precisam de permissão `settings:update` para modificar

---

## Validações de Negócio

### 1. Uma Integração por Tipo por Tenant

**Regra**: Cada tenant pode ter apenas uma integração de cada tipo (whatsapp, smtp, google_calendar).

**Validação:**
```typescript
const existing = await prisma.integration.findUnique({
  where: {
    tenantId_type: {
      tenantId: currentUser.tenantId,
      type: data.type,
    },
  },
});

// Upsert garante que não haverá duplicatas
```

---

### 2. Validação de Configuração por Tipo

#### WhatsApp
- Token é obrigatório
- Número deve estar no formato internacional válido
- API URL é opcional (usa padrão se não fornecido)

#### SMTP
- Host é obrigatório
- Porta deve estar entre 1-65535
- Usuário e senha são obrigatórios
- E-mail remetente deve ser válido
- Secure (SSL/TLS) é boolean

#### Google Calendar
- Configuração é feita via OAuth
- Não requer validação manual de campos

---

### 3. Teste de Conexão

**Regra**: Ao testar conexão, o status deve ser atualizado automaticamente.

**Processo:**
1. Tentar conectar com as credenciais fornecidas
2. Se sucesso: atualizar status para `connected`
3. Se falha: atualizar status para `error`
4. Retornar resultado do teste

**Implementação:**
```typescript
async testConnection(type: string, tenantId: number): Promise<TestConnectionResult> {
  const integration = await getIntegrationByType(tenantId, type);
  
  if (!integration) {
    throw new NotFoundException('Integração não encontrada');
  }

  try {
    let result: TestConnectionResult;

    switch (type) {
      case 'whatsapp':
        result = await testWhatsAppConnection(integration.config);
        break;
      case 'smtp':
        result = await testSMTPConnection(integration.config);
        break;
      case 'google_calendar':
        result = await testGoogleCalendarConnection(integration.config);
        break;
    }

    // Atualizar status
    await updateIntegrationStatus(
      tenantId,
      type,
      result.success ? 'connected' : 'error'
    );

    return result;
  } catch (error) {
    await updateIntegrationStatus(tenantId, type, 'error');
    throw error;
  }
}
```

---

### 4. Criptografia de Dados Sensíveis

**Regra**: Tokens, senhas e tokens OAuth devem ser criptografados antes de salvar no banco.

**Campos a Criptografar:**
- WhatsApp: `token`
- SMTP: `password`
- Google Calendar: `accessToken`, `refreshToken`

**Implementação:**
```typescript
function encryptSensitiveData(config: any, type: string): any {
  const encrypted = { ...config };

  switch (type) {
    case 'whatsapp':
      if (encrypted.token) {
        encrypted.token = encrypt(encrypted.token);
      }
      break;
    case 'smtp':
      if (encrypted.password) {
        encrypted.password = encrypt(encrypted.password);
      }
      break;
    case 'google_calendar':
      if (encrypted.accessToken) {
        encrypted.accessToken = encrypt(encrypted.accessToken);
      }
      if (encrypted.refreshToken) {
        encrypted.refreshToken = encrypt(encrypted.refreshToken);
      }
      break;
  }

  return encrypted;
}
```

---

### 5. OAuth Google Calendar

**Regra**: Fluxo OAuth deve seguir padrão OAuth 2.0.

**Processo:**
1. Usuário clica em "Conectar com Google"
2. Backend gera URL de autorização
3. Usuário é redirecionado para Google
4. Google redireciona de volta com código
5. Backend troca código por tokens
6. Salva tokens criptografados
7. Atualiza status para `connected`

**Implementação:**
```typescript
async initiateGoogleOAuth(tenantId: number): Promise<{ authUrl: string }> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const redirectUri = `${process.env.APP_URL}/api/integrations/google_calendar/oauth/callback`;
  const scope = 'https://www.googleapis.com/auth/calendar';

  const authUrl = `https://accounts.google.com/o/oauth2/auth?` +
    `client_id=${clientId}&` +
    `redirect_uri=${encodeURIComponent(redirectUri)}&` +
    `response_type=code&` +
    `scope=${encodeURIComponent(scope)}&` +
    `access_type=offline&` +
    `prompt=consent&` +
    `state=${tenantId}`; // Passar tenantId no state

  return { authUrl };
}

async completeGoogleOAuth(
  code: string,
  tenantId: number
): Promise<Integration> {
  // Trocar código por tokens
  const tokens = await exchangeCodeForTokens(code);

  // Salvar tokens criptografados
  const config: GoogleCalendarConfig = {
    accessToken: encrypt(tokens.access_token),
    refreshToken: encrypt(tokens.refresh_token),
    email: tokens.email,
    calendarId: 'primary',
  };

  // Criar ou atualizar integração
  const integration = await upsertIntegration(
    tenantId,
    'google_calendar',
    config,
    'Google Calendar'
  );

  // Atualizar status
  await updateIntegrationStatus(tenantId, 'google_calendar', 'connected');

  return integration;
}
```

---

## Casos Especiais

### Integração Não Configurada

**Regra**: Se não houver integração configurada, retornar `null` ou criar estrutura vazia.

**Implementação:**
```typescript
async getIntegrationByType(
  tenantId: number,
  type: string
): Promise<Integration | null> {
  return await prisma.integration.findUnique({
    where: {
      tenantId_type: {
        tenantId,
        type,
      },
    },
  });
}
```

---

### Refresh Token Google Calendar

**Regra**: Tokens OAuth expiram. Deve haver mecanismo de refresh automático.

**Implementação:**
```typescript
async refreshGoogleCalendarToken(tenantId: number): Promise<void> {
  const integration = await getIntegrationByType(tenantId, 'google_calendar');
  
  if (!integration) {
    throw new NotFoundException('Integração Google Calendar não encontrada');
  }

  const config = integration.config as GoogleCalendarConfig;
  const refreshToken = decrypt(config.refreshToken);

  // Trocar refresh token por novo access token
  const newTokens = await refreshAccessToken(refreshToken);

  // Atualizar access token
  config.accessToken = encrypt(newTokens.access_token);
  if (newTokens.refresh_token) {
    config.refreshToken = encrypt(newTokens.refresh_token);
  }

  await upsertIntegration(tenantId, 'google_calendar', config, 'Google Calendar');
}
```

---

## Auditoria

### Operações Auditadas

1. Criação de integração
2. Atualização de integração
3. Teste de conexão
4. Remoção de integração
5. OAuth iniciado/completado

---

## Segurança

### Validação de Tokens

**Regra**: Tokens devem ser validados antes de salvar.

**Implementação:**
```typescript
async validateWhatsAppToken(token: string): Promise<boolean> {
  try {
    // Fazer requisição de teste à API do WhatsApp
    const response = await axios.get('https://api.whatsapp.com/v1/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.status === 200;
  } catch (error) {
    return false;
  }
}
```

---

## Performance

### Cache de Status de Conexão

**Regra**: Status de conexão pode ser cacheado por curto período.

**Implementação:**
```typescript
async getIntegrationStatusCached(
  tenantId: number,
  type: string
): Promise<string | null> {
  const cacheKey = `integration:${tenantId}:${type}:status`;
  const cached = await redis.get(cacheKey);

  if (cached) {
    return cached;
  }

  const integration = await getIntegrationByType(tenantId, type);
  const status = integration?.status || null;

  if (status) {
    await redis.setex(cacheKey, 300, status); // Cache por 5 minutos
  }

  return status;
}
```
