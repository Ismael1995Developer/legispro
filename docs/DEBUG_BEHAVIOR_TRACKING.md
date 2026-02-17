# Debug de Behavior Tracking

## Objetivo

Documentar como ativar e desativar logs de depuracao do sistema de analise comportamental no navegador.

## Como funciona

- Os logs de comportamento usam o utilitario `behaviorDebug`.
- Eles so aparecem quando:
  - `NODE_ENV=development`
  - `NEXT_PUBLIC_BEHAVIOR_DEBUG=true`
- Em producao, os logs ficam desativados por padrao.

## Desenvolvimento (ativar logs)

1. Defina a variavel no `.env`:

```env
NEXT_PUBLIC_BEHAVIOR_DEBUG=true
```

2. Reinicie o servidor (`npm run dev`).
3. Abra o DevTools e filtre por `[BehaviorDebug]`.

Eventos exibidos:

- `page:init`
- `page:finalize`
- `event:calculator`
- `event:assistant`
- `event:whatsapp`
- `event:appointment`
- `event:newsletter`
- `lead:classified`
- `lead:classification_state`
- `lead:alert_attempt`

## Desenvolvimento (desativar logs)

Use uma destas opcoes e reinicie o servidor:

```env
NEXT_PUBLIC_BEHAVIOR_DEBUG=false
```

ou remova a variavel do `.env`.

## Producao (padrao recomendado)

- Mantenha `NEXT_PUBLIC_BEHAVIOR_DEBUG=false`.
- O projeto ja usa `compiler.removeConsole` no `next.config.ts`, removendo `console.log/info/debug` no build de producao.
- Resultado: sem ruido de debug no browser em ambiente produtivo.

## Producao (debug temporario, apenas quando necessario)

Se precisar depurar em producao por janela curta:

1. Defina `NEXT_PUBLIC_BEHAVIOR_DEBUG=true` no ambiente de build.
2. Ajuste temporariamente o `compiler.removeConsole` para nao remover `log/info/debug`.
3. Gere novo build e publique.
4. Ao finalizar investigacao, reverta para o padrao recomendado.

## Boas praticas

- Nao logar dados sensiveis (telefone completo, email completo, tokens).
- Priorizar logs de score, classificacao e tipo de evento.
- Sempre voltar o debug para OFF apos analise.
