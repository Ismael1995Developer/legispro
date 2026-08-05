# Migração de Acordos, Ações e Auditoria

Esta entrega usa a migração `20260804220000_add_agreements_actions_audit` e não adiciona variáveis de ambiente. Permanecem obrigatórias as configurações já existentes, em especial `DATABASE_URL` e `JWT_SECRET`. As integrações DJEN e Google Agenda continuam usando suas configurações atuais.

## Antes da implantação

1. Coloque o painel em janela de manutenção e confirme a versão da aplicação que será implantada.
2. Verifique o histórico sem alterar o banco:

   ```powershell
   npx.cmd prisma migrate status
   ```

3. Se houver migração falha, tabela criada fora do histórico ou divergência entre schema e banco, interrompa a implantação e reconcilie a causa. Não use `migrate resolve` nem marque migrações como aplicadas sem comprovar que todas as operações correspondentes já existem.
4. Faça um backup lógico antes de aplicar a migração:

   ```powershell
   pg_dump $env:DATABASE_URL --format=custom --file=karine-pre-acordos-acoes.dump
   pg_dump $env:DATABASE_URL --schema-only --file=karine-pre-acordos-acoes-schema.sql
   ```

5. Guarde o backup fora do servidor da aplicação e teste que ele pode ser lido com `pg_restore --list`.

## Implantação

```powershell
npm.cmd ci
npx.cmd prisma generate
npx.cmd prisma migrate deploy
npm.cmd run build
```

Depois do deploy, confirme:

- acesso de `ADMIN` e `LAWYER` às APIs de Acordos e Ações;
- criação de um acordo com parcelas e uma única entrada financeira por parcela;
- baixa com data e valor efetivos, refletida no Financeiro e no Dashboard;
- movimentação de ação no Kanban com registro no histórico;
- bloqueio de exclusão de cliente que possua vínculos jurídicos ou financeiros;
- cabeçalho `Cache-Control: private, no-store` nas APIs.

## Retorno e recuperação

A migração é aditiva, exceto pelo reforço da relação entre processo e cliente com `ON DELETE RESTRICT`. O retorno seguro é restaurar o backup em uma base limpa e apontar a versão anterior da aplicação para essa base. Evite remover tabelas ou colunas manualmente em produção, pois Acordos, Ações, histórico e auditoria podem conter dados criados após a implantação.

Em caso de falha antes da liberação aos usuários, preserve os logs, restaure o dump com `pg_restore` e valide o histórico novamente com `npx prisma migrate status`.
