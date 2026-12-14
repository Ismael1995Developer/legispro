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

Conta de agente de IA (`User.kind = AI`) **não entra** por este formulário. A
resposta é a mesma de uma conta inexistente, nenhum código é enviado, e a
recuperação de senha, o link para definir a senha e o desbloqueio também a
recusam. Um cookie de sessão de agente não vale. Regras em
[AGENTES-IA.md](AGENTES-IA.md).

Ainda não existe acesso por chave de API: o modelo `UserApiKey` está no banco,
mas nada emite nem aceita chave.

Não use o login da equipe para automatizar. Não grave a senha de uma pessoa
num agente.
