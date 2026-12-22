<img align="right" width="118" src="frontend/images/mascote-feliz.png" alt="Mascote do Paçoca Manager">

# Paçoca Manager

**Gestão de vendas de paçocas, do custo de produção ao último pagamento.**

Quanto ainda falta receber de cada cliente? Quanto custava produzir um pacote quando a venda aconteceu? O Paçoca Manager reúne vendas, pagamentos e despesas para responder a essas perguntas, mesmo quando o cliente paga em etapas.

[Regras de negócio](#uma-venda-na-prática) · [Arquitetura](#arquitetura) · [Testes](#testes) · [Configuração](#configuração)

## Uma venda na prática

| Evento | Resultado esperado |
| --- | ---: |
| Venda de R$ 15,00 com desconto de R$ 3,00 | R$ 12,00 líquidos |
| Primeiro pagamento de R$ 5,00 | R$ 7,00 em aberto |
| Tentativa de pagar mais R$ 8,00 | Pagamento recusado |
| Pagamento dos R$ 7,00 restantes | R$ 0,00 em aberto |

O desconto entra uma única vez. A venda guarda o custo unitário e a quantidade de paçocas por pacote daquela data. Assim, uma mudança no custo de produção preserva o histórico das vendas anteriores.

Nos relatórios, o **recebido no período** considera a data dos pagamentos. Já o **saldo das vendas do período** considera todos os pagamentos vinculados a elas. Uma venda de março quitada em abril ilustra a diferença.

## Arquitetura

| Componente | Onde começar |
| --- | --- |
| Aplicação web instalável | [HTML, CSS e JavaScript](frontend/) com [service worker](frontend/service-worker.js) |
| Operações sem conexão | [Armazenamento local](frontend/js/offline-db.js) e [fila de sincronização](frontend/js/offline-sync.js) |
| Backend Java 21 | [Spring Boot](pom.xml), Spring Data JPA, PostgreSQL e [telas Thymeleaf](src/main/resources/templates/) |
| Regras de negócio | [Vendas](src/main/java/Service/VendaService.java) e [pagamentos](src/main/java/Service/PagamentoService.java) |
| Serviços complementares | [Histórico e notificações no Supabase](supabase/) e [agendador de push](src/main/java/br/com/dudu/PacocaManager/push/PushNotificationScheduler.java) |

## Testes

Com JDK 21 e Maven instalados, execute na raiz para selecionar os testes de serviço.

```sh
mvn "-Dtest=VendaServiceTest,PagamentoServiceTest" test
```

[VendaServiceTest](src/test/java/Service/VendaServiceTest.java) cobre desconto e custo histórico. [PagamentoServiceTest](src/test/java/Service/PagamentoServiceTest.java) cobre pagamento parcial e valores acima do saldo.

## Configuração

1. Leia as [notas de execução](LEIA-ME-ANTES-DE-EXECUTAR.md). Use um ambiente de teste com dados fictícios.
2. Para o backend, revise [application.properties](src/main/resources/application.properties). Configure um PostgreSQL isolado com `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` e `DB_PASSWORD`. Confira o esquema e a configuração do JPA antes de iniciar com `mvn spring-boot:run`.
3. Para a aplicação em `frontend/`, revise a conexão com o Supabase antes de abrir as telas. Os scripts de histórico e push pressupõem uma base já preparada. Configure autenticação e políticas de acesso por linha (RLS).
4. Para lembretes em segundo plano, siga o [guia de notificações](NOTIFICACOES-PUSH.md). Mantenha a chave de serviço e a chave privada VAPID exclusivamente no servidor.

> O [workflow do GitHub Pages](.github/workflows/pages.yml) usa a branch `master` e publica apenas `frontend/`. A referência a `main` no [guia de publicação](PUBLICACAO-GITHUB-PAGES-E-SEGURANCA.md) está desatualizada. O backend Java requer execução separada.
