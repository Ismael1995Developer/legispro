# Configuração de Branding - LegisPro

Este documento descreve as variáveis de ambiente relacionadas ao branding e personalização do sistema LegisPro, especialmente para configuração de emails.

## Variáveis de Email

As seguintes variáveis devem ser configuradas no arquivo `.env` do servidor para personalizar os emails enviados pelo sistema:

### EMAIL_FROM
**Descrição:** Endereço de email que será usado como remetente de todos os emails enviados pelo sistema.

**Exemplo:**
```bash
EMAIL_FROM=noreply@legispro.com.br
```

**Recomendações:**
- Use um domínio válido relacionado ao seu escritório ou ao sistema
- Configure SPF, DKIM e DMARC no DNS para melhorar a entrega
- Evite usar endereços genéricos como `noreply@gmail.com`

### EMAIL_FROM_NAME
**Descrição:** Nome que aparecerá como remetente nos emails. Este é o nome que os usuários verão na caixa de entrada.

**Exemplo padrão (usando marca LegisPro):**
```bash
EMAIL_FROM_NAME=LegisPro
```

**Exemplo personalizado (nome do escritório):**
```bash
EMAIL_FROM_NAME=Escritório Silva & Associados
```

**Recomendações:**
- Use "LegisPro" para manter a identidade da marca
- Ou personalize com o nome do seu escritório para maior identificação
- Mantenha o nome curto e profissional (máximo 50 caracteres)

### EMAIL_ADMIN
**Descrição:** Endereço de email do administrador do sistema. Usado para notificações administrativas e contato.

**Exemplo:**
```bash
EMAIL_ADMIN=admin@escritorio.com.br
```

**Recomendações:**
- Use um email que seja monitorado regularmente
- Pode ser o mesmo do EMAIL_FROM ou diferente

### EMAIL_REPLY_TO
**Descrição:** Endereço de email para onde as respostas dos emails serão direcionadas.

**Exemplo:**
```bash
EMAIL_REPLY_TO=contato@escritorio.com.br
```

**Recomendações:**
- Use um email que seja monitorado para receber respostas
- Pode ser diferente do EMAIL_FROM para melhor organização

## Exemplo Completo de Configuração

```bash
# Configuração de Email - LegisPro
EMAIL_FROM=noreply@legispro.com.br
EMAIL_FROM_NAME=LegisPro
EMAIL_ADMIN=admin@escritorio.com.br
EMAIL_REPLY_TO=contato@escritorio.com.br
```

## Exemplo com Personalização do Escritório

```bash
# Configuração de Email - Personalizada
EMAIL_FROM=sistema@escritoriosilva.com.br
EMAIL_FROM_NAME=Escritório Silva & Associados
EMAIL_ADMIN=admin@escritoriosilva.com.br
EMAIL_REPLY_TO=contato@escritoriosilva.com.br
```

## Onde Configurar

### Ambiente de Produção
Configure essas variáveis no arquivo `.env` localizado no diretório do projeto no servidor:
```
/path/to/erp-juridico/.env
```

### Ambiente Local (Desenvolvimento)
Use o arquivo de exemplo:
```
docker/env.docker.local.example
```

Copie para:
```
docker/env.docker.local
```

E configure as variáveis conforme necessário.

## Notas Importantes

1. **Marca LegisPro:** O sistema foi desenvolvido com a marca "LegisPro". Recomendamos usar `EMAIL_FROM_NAME=LegisPro` para manter a consistência da marca, mas você pode personalizar conforme necessário.

2. **Segurança:** Nunca commite o arquivo `.env` no repositório Git. Ele contém informações sensíveis.

3. **Validação:** Após configurar, reinicie os containers Docker para que as mudanças tenham efeito:
   ```bash
   docker compose -f docker/docker-compose.prod.yml restart
   ```

4. **Teste:** Sempre teste o envio de emails após configurar para garantir que tudo está funcionando corretamente.

## Suporte

Para mais informações sobre configuração do sistema, consulte a documentação principal em `README.md`.
