# Agentes de IA

Um agente de IA é uma conta do escritório sem login (`User.kind = AI`). Hoje existe só o
**cadastro**: o agente ainda não autentica. Nenhuma chave de API é emitida nem aceita, e
`AGENT_API_ENABLED` fica `false` (nenhum código lê essa variável).

## Regras em vigor

- **Um escritório só.** O vínculo é criado junto com o agente e não muda. O banco recusa
  um segundo vínculo, mesmo com o primeiro inativo.
- **Departamentos autorizados.** Ao menos um, e ativo. O primeiro é o principal do vínculo
  (`TenantMembership.primaryDepartmentId`); os demais ficam em `UserDepartment`.
- **Nenhuma permissão por padrão.** O agente não tem cargo: vale só o que foi marcado,
  gravado como exceção do vínculo. Salvar com a lista vazia remove tudo.
- **Só um administrador do escritório** cria, edita e muda o status. `users:MANAGE` não
  basta.
- **Sem login e sem senha.** Login, sessão por cookie, "esqueci a senha", link para definir
  a senha, desbloqueio e redefinição pelo administrador recusam o agente. A resposta do
  login é a mesma de uma conta inexistente.
- **Agente não é pessoa.** Não aparece como responsável, gestor, participante, sócio nem
  destinatário, e não recebe transferência de responsabilidades.

## O que um agente pode receber

A fonte única é `src/lib/permissions/agent-policy.ts`.

- **Recursos:** só os que têm alcance no catálogo (clientes, processos, prazos…). Nunca:
  usuários, cargos, departamentos, configurações, auditoria, importação e exportação e
  artigos.
- **Alcances:** próprios, atribuídos e departamento. `ALL` e `SUBORDINATES` são recusados,
  porque com eles os departamentos autorizados não limitariam nada.

A regra vale três vezes: ao gravar (API), ao ler as permissões (o que estiver fora do teto é
descartado) e, para cargo, papel, titularidade e gestor, no banco.

## Status

| Ação      | Status      | Efeito                                                                |
| --------- | ----------- | --------------------------------------------------------------------- |
| Criar     | `SUSPENDED` | Nasce suspenso. Ativar é um passo separado.                           |
| Ativar    | `ACTIVE`    | Exige `ai_connect`.                                                   |
| Suspender | `SUSPENDED` | Pode voltar a ser ativado. Continua ocupando a cota.                  |
| Revogar   | `INACTIVE`  | Definitivo, inclusive no banco. Libera a cota. O cadastro fica salvo. |

Agente não é excluído nem desvinculado, para preservar o histórico. Cada mudança grava, na
mesma transação, uma linha em `AuditLog` com o escritório, o autor e o antes/depois:
`AGENT_CREATED`, `AGENT_UPDATED`, `AGENT_ACTIVATED`, `AGENT_SUSPENDED` e `AGENT_REVOKED`.

## Plano

O recurso `ai_connect` e a cota `limits.aiAgents` chegam pela ponte com a LeadForge, em
`Tenant.entitlements`:

```json
{
  "modules": ["essencial", "processos"],
  "features": ["ai_connect"],
  "limits": { "users": 5, "aiAgents": 2 }
}
```

- Ausente, nulo ou malformado é **desligado** e cota **0**, inclusive em escritório sem plano
  gravado. Por isso `ai_connect` não é um módulo: nesse escritório todos os módulos valem.
- Agente não ocupa vaga de usuário. Ativos e suspensos ocupam a cota de agentes.
- Desligar `ai_connect` impede criar e ativar. Ver, editar, suspender e revogar continuam.
- A ponte regrava os direitos a cada sincronização: um valor posto à mão não dura.

## API

| Rota                                                     | Para quê                                                                      |
| -------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `GET /api/painel/usuarios`                               | Lista com `kind` e o bloco `agents` (`enabled`, `canManage`, `limit`, `used`) |
| `POST /api/painel/usuarios` com `kind: "AI"`             | Cria o agente                                                                 |
| `PUT /api/painel/usuarios/:id` com `kind: "AI"`          | Edita nome, observações, departamentos e permissões                           |
| `POST /api/painel/usuarios/:id/status-agente` `{action}` | `activate`, `suspend` ou `revoke`                                             |

O corpo do agente é estrito: e-mail, senha, cargo, gestor ou status são recusados com 400.

## Para quem for escrever uma consulta de pessoas

Seletor de responsável, gestor ou destinatário usa `HUMAN_ONLY` (`agent-policy.ts`) no filtro
do `User`. Sem isso, o agente aparece como se fosse alguém da equipe.
