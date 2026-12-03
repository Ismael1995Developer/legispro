# Identificação de processos nas telas

Regras de negócio da identificação de processos no painel. Exemplos e nomes são fictícios.

## Regra de exibição

1. **O cliente vinculado vem primeiro; o CNJ é informação secundária** e sempre pode ser copiado com um clique.
2. **Só cliente vinculado ao processo.** Nunca se infere o cliente a partir do nome das partes nem do texto de comunicações.
3. **Três estados:**
   - com cliente visível: o nome;
   - sem cliente vinculado: **Cliente não vinculado** (por exemplo, "Processos identificados", que nascem só do CNJ das comunicações);
   - cliente existe, mas a pessoa não pode vê-lo: **Cliente com acesso restrito**, sem o nome.
4. **Sem CNJ** (pré-processo): "Aguardando protocolo".

## Permissões (RBAC)

- Ver o processo não implica ver o cliente. O nome só sai com `clients:VIEW` e dentro do escopo do cliente (`clientScopeWhere`).
- O servidor decide: o dado de um cliente restrito nem chega ao navegador.
- Administrador vê todos. Modo suporte segue as regras da sessão.
- Cobertura nesta etapa: audiências a confirmar (Agenda, Dashboard, ficha), prazos e audiências do Dashboard e Central de notificações. As listas que já mostravam o cliente pelo escopo do processo (Processos, Publicações) mantêm o comportamento; endurecê-las é uma etapa própria.

## Desempenho

Sem N+1: cada tela traz o nome do cliente na mesma consulta do processo, ou uma única consulta em lote (`visibleClientIds`) para a página inteira.

## Central de notificações

O texto gravado do aviso não carrega CNJ nem cliente (eles ficariam desatualizados e fora do RBAC). A leitura anexa `identity` (cliente, estado de acesso e CNJ) só para avisos que a pessoa ainda pode ver. Avisos criados antes desta mudança mantêm o texto original.

## Componentes

`ProcessNumberCopy` e `ProcessIdentity`, com exemplos, estão em `src/components/painel/identificacao/README.md`. Em telas novas, use-os em vez de formatar o CNJ à mão.
