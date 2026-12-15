# PWA e notificações push — Paçoca Manager

Esta implementação adiciona instalação como PWA, Service Worker, tela de preferências e um agendador no backend Java para enviar um resumo diário de pendências. O envio é feito ao dono da conta; não envia mensagens aos clientes e não altera a integração de cobrança pelo WhatsApp.

## 1. Aplicar o banco de dados

1. Abra o projeto no Supabase.
2. Entre em **SQL Editor**.
3. Abra `supabase/002_notificacoes_push.sql`, copie todo o conteúdo e execute.
4. Se ocorrer erro de coluna/tabela, pare e confira o esquema real antes de prosseguir. A função de resumo pressupõe `user_id` em `vendas` e `saldos_iniciais`, e os campos usados no restante do sistema: `valor_total`, `valor_inicial`, `venda_id`, `saldo_inicial_id` e `valor_pago`.

## 2. Gerar chaves VAPID

No computador com Node.js instalado, abra o terminal e execute:

```powershell
npx web-push generate-vapid-keys
```

Guarde as duas chaves. Edite `frontend/js/push-config.js` e substitua `COLE_A_CHAVE_PUBLICA_VAPID_AQUI` pela chave pública. A chave privada **nunca** deve ser colocada em HTML, JavaScript do frontend, Git ou arquivo distribuído ao usuário.

## 3. Configurar o backend Java

Defina as variáveis de ambiente no PowerShell antes de iniciar o Spring Boot:

```powershell
$env:SUPABASE_URL="https://szsogsjfcyjlfdvfwvad.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY="COLE_A_SERVICE_ROLE_KEY_DO_SUPABASE"
$env:VAPID_PUBLIC_KEY="COLE_A_CHAVE_PUBLICA_VAPID"
$env:VAPID_PRIVATE_KEY="COLE_A_CHAVE_PRIVADA_VAPID"
$env:VAPID_SUBJECT="mailto:seu-email@exemplo.com"
```

A `service_role` e a chave privada VAPID são segredos de servidor. Não as envie em mensagens, não as coloque no frontend e não faça commit delas.

Inicie o backend na pasta raiz do projeto:

```powershell
.\mvnw.cmd spring-boot:run
```

O backend original também está configurado para conectar ao PostgreSQL local em `localhost:5432`, banco `pacoca_manager`. Esse banco precisa estar disponível para o Spring Boot iniciar conforme a configuração atual do projeto, mesmo que o agendador de push consulte as pendências no Supabase.

O agendador verifica a cada cinco minutos e respeita o horário configurado para a conta no fuso `America/Sao_Paulo`. A tabela `notificacoes_push_enviadas` e sua restrição única impedem mais de um resumo por conta, tipo e dia.

## 4. Publicar o frontend com HTTPS

O PWA e o Push API exigem contexto seguro. `localhost` funciona no próprio computador, mas não torna o site acessível com segurança no celular. Publique a pasta `frontend` em um host HTTPS (por exemplo, hospedagem estática com HTTPS) e mantenha os caminhos relativos do projeto. Não publique a pasta do backend nem arquivos com segredos junto do frontend.

## 5. Ativar no celular ou computador

1. Abra o endereço HTTPS do frontend e entre na sua conta.
2. Abra **Notificações** no menu.
3. Escolha **Instalar aplicativo** ou use o menu do navegador para adicionar à tela inicial.
4. Escolha **Ativar notificações** e permita o envio no navegador/sistema.
5. Defina o horário e salve.

Para testar, mantenha o backend ligado e aguarde o horário definido. O envio ocorre dentro da janela de verificação de cinco minutos. O navegador/sistema operacional pode controlar a apresentação das notificações.

## 6. Limitações importantes

- O resumo é diário por conta e informa quantidade de clientes com pendência e valor total; não dispara uma notificação separada para cada cliente.
- O backend precisa permanecer ligado em um computador/servidor. Para notificações confiáveis 24 horas, hospede-o em um serviço que não suspenda o processo.
- O Service Worker não armazena páginas autenticadas nem dados financeiros em cache offline.
- O SQL precisa ser validado contra o esquema real do Supabase antes do primeiro uso. A compilação Maven e o envio real também precisam ser testados no ambiente do projeto com as credenciais e chaves configuradas.
