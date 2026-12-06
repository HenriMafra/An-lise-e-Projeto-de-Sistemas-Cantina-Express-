# Cantina Express — 1. Descoberta e contexto

> Etapa 1 de 4 do SDD · [Índice](README.md) · [Especificação e refinamento →](specs.md)

## O problema

No intervalo entre aulas, alunos e servidores perdem de 15 a 25 minutos na fila da cantina do campus, e muitos desistem de comer. O processo atual é todo manual:

- O cliente espera na fila para pedir e pagar e depois espera de novo pelo preparo.
- O caixa anota os pedidos em papel, e erros e pedidos trocados são comuns.
- A cozinha não sabe o volume de pedidos antes do pico e produz demais ou de menos.
- O cardápio muda todo dia, mas só aparece num quadro na parede.
- O pagamento aceita Pix e cartão em maquininhas de empresas diferentes, sem integração com nada.

**Frase-resumo:** _"Queremos tirar a fila da cantina: o aluno pede e paga pelo app, a cozinha recebe o pedido na hora e avisa quando está pronto."_

## Objetivo

- Reduzir o tempo total do cliente na cantina para **menos de 5 minutos** (só a retirada).
- Eliminar os erros de anotação nos pedidos feitos pelo sistema.
- Dar à cozinha a previsão dos pedidos por horário.

## Escopo

| Dentro do escopo | Fora do escopo (versões futuras) |
| --- | --- |
| Cardápio online | Entrega na sala |
| Carrinho com adicionais | Controle de estoque de matéria-prima |
| Pagamento por Pix e cartão de crédito | Nota fiscal eletrônica |
| Fila da cozinha e status do pedido | Programa de fidelidade |
| Notificações (e-mail e push) | Pagamento com dinheiro, VR/VA ou voucher |
| Relatórios de vendas | |

## Atores

| Ator | Quem é | O que faz no sistema |
| --- | --- | --- |
| Cliente | Aluno, professor ou servidor | Consulta o cardápio, faz, paga e cancela pedidos, acompanha o status |
| Atendente/Cozinha | Funcionário da cantina | Vê a fila, muda o status, marca esgotados, cancela pedidos que não podem ser atendidos e confirma a retirada |
| Administrador | Dono ou gerente da cantina | Cadastra produtos, preços, horários e funcionários; vê relatórios |
| Gateway de pagamento | Sistema externo (provedor de Pix, operadora de cartão) | Processa, confirma e estorna pagamentos |
| Serviço de notificação | Sistema externo (e-mail, push) | Entrega avisos ao cliente |

## Premissas e restrições

- O projeto é acadêmico: os gateways de pagamento serão **simulados (sandbox)**, mas com interfaces diferentes entre si, como na vida real.
- Só usuários com e-mail institucional podem se cadastrar.
- A cantina funciona de segunda a sábado, das 7h às 22h.
- Funcionários não precisam de e-mail institucional: as contas são criadas pelo administrador.
- O atendimento no balcão continua para quem não usa o sistema, e a nota fiscal segue o processo atual da cantina.

---

[Índice](README.md) · [Especificação e refinamento →](specs.md)
