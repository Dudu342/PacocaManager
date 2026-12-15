# Paçoca Manager — notas desta revisão

## O que foi revisado

- O valor persistido em `vendas.valor_total` passa a ser o **valor líquido** (valor bruto menos desconto). `vendas.valor_desconto` continua guardando o desconto concedido.
- O formulário de venda agora recebe o valor bruto, apresenta bruto/desconto/líquido e envia ao servidor o valor líquido. O desconto é validado para não ser negativo nem maior que o bruto.
- O custo unitário e a quantidade de paçocas por pacote são copiados do custo ativo no momento da venda. A edição da venda preserva esse custo histórico.
- Pagamentos são validados contra o saldo restante. Edição e exclusão de pagamento recalculam o saldo a partir dos registros existentes.
- Edição e exclusão de despesas atualizam os valores consolidados na próxima leitura.
- Venda com pagamentos vinculados não pode ser excluída. Primeiro é necessário excluir os pagamentos relacionados, com confirmação na interface.
- Relatórios calculam o saldo pendente das vendas do período com todos os pagamentos já vinculados a cada venda; o total recebido do relatório continua respeitando o período selecionado.
- Compra de estoque permanece excluída das despesas operacionais usadas no lucro líquido.
- Foram adicionadas ações de editar/excluir nas listas de vendas, pagamentos e despesas, além de apresentação em cartões no celular para tabelas de clientes e vendas. As páginas que já tinham cartões móveis foram preservadas.
- Mascotes de estados vazios receberam um pequeno aumento, mantendo proporção e identidade visual.

## Banco de dados e dados antigos

O banco PostgreSQL não foi conectado nem alterado durante esta revisão. A configuração `ddl-auto=none` foi preservada; nenhuma tabela ou relacionamento foi recriado.

**Atenção aos registros de vendas já existentes:** a versão anterior enviava `valorTotal` e `valorDesconto` separadamente, mas não há como concluir apenas pelo ZIP se cada registro antigo foi gravado como bruto ou líquido. Por segurança, esta revisão não executa uma migração automática nos dados existentes. Antes de usar os indicadores com o histórico antigo, confira algumas vendas com desconto diretamente no banco. Para vendas antigas gravadas como valor bruto, o valor líquido correto é `valor_total - valor_desconto`; não aplique essa subtração em registros que já estejam líquidos.

## Configuração de conexão

O arquivo `src/main/resources/application.properties` mantém o banco `pacoca_manager`, a configuração original de JPA e a porta 8080. Foi explicitado o driver `org.postgresql.Driver`.

Se o IntelliJ continuar mostrando `Failed to configure a DataSource: 'url' attribute is not specified`, faça **Maven > Reload Project** e depois **Build > Rebuild Project**. O diretório `target/` não é incluído neste ZIP justamente para evitar classes compiladas antigas e um `application.properties` desatualizado. Confirme também que o serviço PostgreSQL está ativo e que o banco existe.

> Segurança: a configuração original do projeto contém uma senha de banco em texto puro. Recomenda-se trocar essa senha no PostgreSQL e migrar a credencial para uma variável de ambiente antes de compartilhar o projeto.

## Executar

Abra a pasta do projeto no IntelliJ como projeto Maven e aguarde o download das dependências. Com Maven instalado, execute na pasta que contém `pom.xml`:

```bash
mvn clean test
mvn spring-boot:run
```

A aplicação usa Java 21. O `mvnw` que veio no ZIP original não tinha a pasta `.mvn/wrapper` necessária para funcionar, então use o Maven integrado do IntelliJ ou instale o Maven no sistema.

## Testes

Foram adicionados testes unitários para:

- Venda com bruto de R$ 16,00, desconto de R$ 4,00 e valor líquido de R$ 12,00, preservando custo unitário histórico de R$ 0,9917.
- Pagamento parcial de R$ 5,00 sobre venda líquida de R$ 12,00, com saldo de R$ 7,00.
- Rejeição de pagamento acima do saldo.
- Rejeição de desconto negativo.

A sintaxe dos scripts JavaScript embutidos nas páginas foi verificada com Node.js. **Não foi possível executar `mvn test` nem compilar a aplicação neste ambiente**, porque não há Maven instalado e o wrapper original está incompleto; portanto os testes Java ainda precisam ser executados no IntelliJ/Maven antes de considerar o sistema validado em execução.


## Backup completo e histórico de alterações

### Ativar o histórico (obrigatório uma única vez)

1. Abra o painel do projeto no Supabase.
2. Entre em **SQL Editor**.
3. Abra e execute o arquivo `supabase/001_historico_alteracoes.sql`.
4. Depois, acesse `frontend/historico.html` pelo sistema.

A migração cria a tabela `historico_alteracoes`, ativa RLS para que cada conta consulte somente o próprio histórico e instala gatilhos nas tabelas de clientes, vendas, pagamentos, pagamentos de saldos, despesas, custos de produção e saldos iniciais. O histórico registra inclusões, edições e exclusões feitas **depois** da instalação; ele não reconstrói alterações anteriores.

### Gerar e restaurar backup

- A página `frontend/backup.html` exporta os registros em um arquivo JSON, incluindo o histórico.
- A restauração aceita backups das versões 1 e 2 gerados pelo Paçoca Manager.
- O arquivo só pode ser restaurado pela mesma conta que o gerou.
- A recuperação usa `upsert` em lotes e preserva os IDs e relacionamentos. Registros com o mesmo ID são atualizados; os demais dados existentes não são apagados.
- Faça um backup dos dados atuais antes de restaurar. Se ocorrer uma falha durante a recuperação, alguns lotes anteriores podem já ter sido aplicados; nesse caso, corrija a causa e execute a restauração novamente.
- A tabela `historico_alteracoes` precisa existir antes de gerar/restaurar backups da versão 2. Execute a migração SQL acima primeiro.

O backup cobre os dados das tabelas listadas na página; ele não exporta usuários do Supabase Auth, políticas RLS, funções SQL, arquivos do Storage nem configurações do projeto Supabase.

---

## PWA e notificações push

Leia `NOTIFICACOES-PUSH.md` antes de ativar as notificações. É necessário executar `supabase/002_notificacoes_push.sql`, configurar as chaves VAPID e a variável `SUPABASE_SERVICE_ROLE_KEY` somente no backend, publicar o frontend em HTTPS e manter o Spring Boot em execução. Não coloque chaves secretas no frontend.


## Publicação na internet

Consulte `PUBLICACAO-GITHUB-PAGES-E-SEGURANCA.md` antes de publicar. O GitHub Pages hospeda somente o frontend; autenticação e RLS no Supabase são obrigatórias, e o backend Java precisa de hospedagem separada para notificações contínuas.
