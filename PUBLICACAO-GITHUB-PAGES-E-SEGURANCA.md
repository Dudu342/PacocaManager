# Publicação do Paçoca Manager — GitHub Pages

## O que esta configuração faz

O workflow `.github/workflows/pages.yml` publica somente a pasta `frontend/` quando houver push na branch `main`. O backend Java, arquivos SQL, configurações locais e credenciais não são publicados pelo Pages.

## Atenção: GitHub Pages não torna o site privado

Mesmo que o repositório seja privado, o site publicado pelo GitHub Pages normalmente é acessível publicamente. Não use o endereço do site como mecanismo de segurança.

A proteção real dos dados precisa ser feita no Supabase:
- autenticação obrigatória em todas as páginas internas;
- Row Level Security (RLS) habilitada em todas as tabelas com dados de clientes/negócio;
- políticas que restrinjam SELECT/INSERT/UPDATE/DELETE ao `auth.uid()` do proprietário;
- nenhuma chave `service_role` no frontend;
- operações administrativas e notificações somente no backend.

Antes de publicar, revise no Supabase > Database > Tables se RLS está habilitada em TODAS as tabelas de negócio e se as políticas estão corretas. As migrações SQL que acompanham este projeto não comprovam, sozinhas, que todas as tabelas antigas já estão protegidas.

## Como publicar

1. Crie um repositório no GitHub. Para reduzir exposição do código-fonte, pode mantê-lo privado, mas lembre-se: isso não torna o site Pages privado.
2. Envie o conteúdo da pasta `PacocaManager/` para a raiz do repositório, incluindo `.github/workflows/pages.yml`.
3. No GitHub, abra Settings > Pages e selecione a publicação por GitHub Actions, se solicitado.
4. Faça push na branch `main` ou execute o workflow manualmente em Actions.
5. Aguarde o workflow terminar e abra a URL informada pelo GitHub.
6. Teste login, navegação entre páginas, vendas, clientes, pagamentos, despesas, WhatsApp, backup e histórico antes de usar no dia a dia.

O frontend usa caminhos relativos e o manifest/service worker ficam na pasta `frontend/`; o workflow publica o conteúdo dessa pasta na raiz do domínio Pages, mantendo os caminhos relativos.

## Backend e notificações

GitHub Pages hospeda apenas o frontend estático. Ele não executa o Spring Boot nem o agendador de notificações. Para notificações funcionarem com o computador desligado, o backend Java precisa ser hospedado em um serviço que mantenha o processo ativo e tenha acesso seguro ao Supabase.

O `application.properties` agora exige `DB_PASSWORD` por variável de ambiente para não incluir senha de banco no repositório. Configure essa variável no ambiente onde o backend for executado. Também configure `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` somente no ambiente seguro do backend.

## Credenciais

- A chave publishable/anon do Supabase pode aparecer no frontend, desde que RLS esteja corretamente configurada.
- Nunca publique `service_role`, chave privada VAPID, senha PostgreSQL ou tokens pessoais.
- Se alguma credencial privada real já foi enviada a um repositório remoto ou compartilhada, faça a rotação/revogação no serviço correspondente.
