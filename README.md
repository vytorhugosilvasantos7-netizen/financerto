# FinanCerto

Aplicativo web feito para celulares: em navegadores de desktop com mouse, mostra um aviso para abrir no telefone. Anote despesas pelo celular e consulte os mesmos registros em outros dispositivos móveis. A conta e o banco de dados são gerenciados pelo Supabase; cada usuário só pode ler, criar e excluir os próprios gastos.

## Preparar o Supabase

1. No SQL Editor do projeto Supabase configurado em `config.js`, execute `supabase/migrations/20261211000000_create_personal_expenses.sql`.
2. Em **Authentication → Providers → Email**, mantenha o provedor de e-mail ativo e permita novos cadastros por e-mail. Para exigir confirmação, configure a URL publicada em **Authentication → URL Configuration**.
3. Use a chave pública `publishable` no navegador. Nunca coloque uma chave `service_role` neste app.

O cadastro público cria contas autenticadas; após a aplicação da migration, a política RLS da tabela limita cada conta aos registros próprios.

O projeto Supabase do FinanCerto é separado. Antes de usar o app, aplique a migration e confirme que o RLS está ativo em `personal_expenses` e que duas contas diferentes não conseguem acessar os dados uma da outra. Contas e gastos eventualmente existentes em outro projeto não são transferidos automaticamente. Ao trocar de conta, o app limpa o resumo local e ignora respostas de consultas anteriores.

## Publicar e usar

Publique a pasta `gastos` como raiz de um site estático (por exemplo, um projeto separado na Vercel). Cadastre a origem publicada em **Authentication → URL Configuration**. Abra o endereço no iPhone ou em outro celular, crie uma conta e entre. Os gastos ficam sincronizados no Supabase e aparecem ao entrar com a mesma conta em outro dispositivo.

Para adicionar à tela inicial, abra o site no navegador do celular e use a opção **Adicionar à Tela de Início**. O formulário rápido abre pelo botão **Adicionar gasto**.

## Abrir com Toque Atrás no iPhone

1. Publique o site em HTTPS, abra-o no Safari do iPhone e entre na conta.
2. No FinanCerto, abra **Configurar Toque Atrás no iPhone** e copie o link gerado. Ele termina em `?novo=1` e não contém dados da conta.
3. No app **Atalhos**, crie um atalho com a ação **Abrir URLs**, cole o link e salve.
4. Em **Ajustes → Acessibilidade → Toque → Toque Atrás**, escolha **Toque Duplo** ou **Toque Triplo** e selecione o atalho criado.

O gesto é reconhecido pelo iOS, não pelo site. Ao abrir o link, o formulário aparece depois que a conta estiver autenticada; pode ser necessário entrar novamente no navegador. A disponibilidade depende do aparelho e do sistema. Em outros celulares, o suporte a gesto traseiro e a atalhos varia conforme o fabricante.
