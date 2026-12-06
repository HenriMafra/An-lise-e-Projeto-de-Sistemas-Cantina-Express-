# Semana 1 — Análise de requisitos

> Branch: `semana-1` · [Plano das 4 semanas](../ROADMAP.md) · Etapas 1 e 2 do [SDD](../sdd/README.md)

## Objetivo

Entender **o problema antes de pensar em tecnologia**. Nesta semana não existe código: o grupo descobriu quem usa
a cantina, o que dói hoje e o que o sistema precisa fazer. Cada necessidade virou um requisito com **ID** e
**critério de aceite** verificável, porque nas semanas seguintes todo código e todo teste vai apontar para esses IDs.

## Artefatos

| Artefato | Arquivo |
|---|---|
| Especificação do problema e requisitos (documento entregue) | [originais/cantina-express-especificacao-revisada.pdf](../originais/cantina-express-especificacao-revisada.pdf) |
| SDD etapa 1: Descoberta (problema, atores, escopo, concorrentes) | [sdd/discovery.md](../sdd/discovery.md) |
| SDD etapa 2: Especificação (RF, RNF, RN e cenários Dado/Quando/Então) | [sdd/specs.md](../sdd/specs.md) |

## Resumo em 30 segundos

- **Problema:** de 15 a 25 minutos de fila no intervalo, pedidos anotados em papel e a cozinha sem previsão do que vai sair.
- **Solução:** o cliente pede e paga pelo site (celular ou computador). A cozinha recebe o pedido já pago, marca como pronto, o cliente é avisado e retira no balcão com um código de 4 dígitos.
- **Meta mensurável:** cliente fica menos de 5 minutos na cantina; zero erro de anotação nos pedidos feitos pelo sistema.
- **Números:** 17 requisitos funcionais (RF), 13 não funcionais (RNF) e 7 regras de negócio (RN), todos com ID e critério de aceite.
- **Fora do escopo:** entrega na sala, estoque de matéria-prima, nota fiscal, fidelidade e pagamento em dinheiro/VR.

## Conceitos da semana

| Conceito | O que é | Exemplo do projeto |
|---|---|---|
| **Requisito funcional (RF)** | Algo que o sistema **faz** | RF08: cancelar pedido |
| **Requisito não funcional (RNF)** | **Como** o sistema deve ser (qualidade) | RNF02: responder em até 500 ms |
| **Regra de negócio (RN)** | Política da cantina que **limita** um RF | RN03: cliente só cancela antes do preparo |
| **Critério de aceite** | Condição objetiva que diz se o requisito foi cumprido | "O total do relatório bate com a soma dos pagamentos não estornados" |
| **Ator** | Quem interage com o sistema (pessoa ou sistema externo) | Cliente, Atendente, Administrador, Gateway de pagamento |
| **Prioridade** | Ordem de construção | Alta = sem isso não existe produto |

## Como esta semana foi usada depois

- Semana 2: a arquitetura foi desenhada para atender os RNFs (desempenho, segurança, LGPD).
- Semanas 3 e 4: cada critério de aceite virou um **teste automatizado** com o ID no nome do arquivo
  (ex.: `tests/aceite/rf05-pagamento.test.ts`).

## Perguntas prováveis

**Por que começar pelos requisitos e não pelo código?** Porque mudar uma frase na especificação custa minutos e
mudar o código pronto custa dias. Também é o que dá o "certo ou errado" do projeto: sem critério de aceite não
dá para dizer se algo funciona.

**Qual a diferença entre RF e RN?** O RF diz o que o sistema faz ("cancelar pedido"). A RN é a regra do negócio que
limita esse RF ("só antes de entrar em preparo"). A RN pode mudar sem mudar o RF.

**Por que "rápido" não é um bom requisito?** Porque não dá para testar. "95% das respostas em até 500 ms com 300
usuários simultâneos" dá, e foi testado na Semana 4.
