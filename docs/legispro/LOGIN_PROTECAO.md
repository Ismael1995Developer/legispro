# Proteção do login humano

O formulário em `/painel/login` é para pessoas da equipe. Ele não é a porta
de entrada das contas de agente.

## O que o formulário faz

- **Permanecer logado** guarda a sessão por 10 dias neste navegador. Sem essa
  opção, a sessão acaba quando o navegador fecha.
- **Verificação humana (Cloudflare Turnstile).** Com
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY` e `TURNSTILE_SECRET_KEY` definidas, o
  login só continua depois que o Cloudflare aceita o token. O servidor confere
  o token em `https://challenges.cloudflare.com/turnstile/v0/siteverify`.
  Sem as duas chaves, o login não exige o desafio (é o caso de um ambiente
  que ainda não recebeu o widget real).
- **Campo invisível `website`.** Fica fora da tela e fora da ordem do teclado.
  Uma pessoa não o preenche. Um programa que completa o formulário inteiro
  costuma preenchê-lo, e aí o login responde como se o e-mail ou a senha
  estivessem errados, sem abrir sessão. Não conte com esse campo contra um
  programa que saiba ignorá-lo: para isso serve o Turnstile.

## Agentes e outras IAs

Algumas contas de agente vão ter um código de acesso próprio. Elas **não**
entram por este formulário e **não** passam pelo campo invisível nem pelo
Turnstile. O acesso delas é pela API, com a chave da conta (`User.kind = AI`,
modelo `UserApiKey`, prefixo visível `lpk_`). A chave completa aparece uma
vez, na geração; no banco fica só o hash.

Não use o login da equipe para automatizar. Não grave a senha de uma pessoa
num agente.
