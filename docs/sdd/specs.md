# Cantina Express — 2. Especificação e refinamento

> Etapa 2 de 4 do SDD · [← Descoberta e contexto](discovery.md) · [Índice](README.md) · [Planejamento técnico →](plan.md)

> **Requisito funcional (RF)** é **o que** o sistema faz. **Requisito não funcional (RNF)** é **como** ele deve se comportar (qualidade, limites, tecnologia).
> Todo requisito tem um critério de aceite verificável, que depois vira teste.

## Requisitos funcionais

| ID | Requisito | Ator | Critério de aceite | Prioridade |
| --- | --- | --- | --- | --- |
| RF01 | Cadastrar-se e fazer login com e-mail institucional e senha | Cliente | Um e-mail fora do domínio da instituição é recusado, e a conta só é ativada pelo link enviado ao e-mail | Alta |
| RF02 | Consultar o cardápio do dia com nome, foto, preço e disponibilidade | Cliente | Um produto marcado como esgotado aparece sem botão de compra | Alta |
| RF03 | Montar o carrinho e personalizar itens com adicionais pagos (ex.: queijo extra, ovo) | Cliente | O preço do item é o preço base mais o de cada adicional escolhido | Alta |
| RF04 | Escolher o horário de retirada entre os horários disponíveis | Cliente | Um horário lotado ou próximo demais não aparece como opção | Média |
| RF05 | Pagar o pedido por Pix ou cartão de crédito | Cliente | O pedido só vai para a cozinha depois que o gateway confirma o pagamento | Alta |
| RF06 | Acompanhar o status do pedido: Aguardando pagamento → Pago → Em preparo → Pronto → Retirado (ou Cancelado / Não retirado) | Cliente | Uma mudança de status aparece para o cliente em até 5 s | Alta |
| RF07 | Receber notificação quando o pedido ficar pronto, pelo canal escolhido (e-mail ou push) | Cliente | Ao marcar "Pronto", a notificação é enviada pelo canal preferido; sem push disponível, vai por e-mail | Alta |
| RF08 | Cancelar o pedido antes de entrar em preparo, com estorno se já estiver pago | Cliente | Um pedido "Em preparo" não mostra a opção de cancelar | Média |
| RF09 | Ver a fila de pedidos em ordem de horário de retirada e mudar o status | Atendente | Um novo pedido pago aparece na fila sem recarregar a tela | Alta |
| RF10 | Confirmar a retirada pelo código de 4 dígitos do pedido | Atendente | Um código errado não permite marcar o pedido como retirado; não há dois pedidos em aberto com o mesmo código | Alta |
| RF11 | Cadastrar, editar e desativar produtos, adicionais e preços | Administrador | Cliente e atendente não conseguem acessar essa função | Alta |
| RF12 | Marcar um produto como esgotado na hora | Atendente, Administrador | O produto esgotado sai do carrinho de quem ainda não pagou, e cobranças em aberto com ele são canceladas | Média |
| RF13 | Gerar relatório de vendas por dia e por produto, exportando em PDF ou CSV | Administrador | O total do relatório bate com a soma dos pagamentos não estornados do período | Média |
| RF14 | Consultar o histórico dos próprios pedidos e repetir um pedido anterior | Cliente | "Repetir" monta o carrinho com os itens e adicionais ainda disponíveis, aos preços atuais | Baixa |
| RF15 | Configurar os horários de retirada, a capacidade de cada um e os turnos | Administrador | A mudança vale para os novos pedidos, sem alterar os já feitos | Média |
| RF16 | Cancelar um pedido pago que não possa ser atendido, informando o motivo | Atendente, Administrador | O cliente é avisado e recebe estorno integral | Média |
| RF17 | Criar e desativar contas de funcionários | Administrador | Funcionário não precisa de e-mail institucional, e conta desativada não entra no sistema | Alta |

## Requisitos não funcionais

| ID | Categoria | Requisito | Como medir |
| --- | --- | --- | --- |
| RNF01 | Arquitetura | Sistema cliente-servidor: um site responsivo, usado no computador e no celular, usa uma API REST central, e o servidor segue o MVC | Regras de negócio validadas no servidor; revisão de código |
| RNF02 | Desempenho | O cardápio carrega em até 2 s, e a API responde em até 500 ms em 95% das requisições, sem contar a espera pelo gateway | Teste de carga |
| RNF03 | Escalabilidade | Suportar 300 usuários simultâneos no pico do intervalo sem erro | Teste de carga com 300 usuários |
| RNF04 | Disponibilidade | 99% de disponibilidade no horário de funcionamento (7h–22h, seg–sáb) | Monitoramento de uptime |
| RNF05 | Segurança | Senhas com hash (bcrypt), comunicação só por HTTPS e autenticação por token JWT com expiração | Teste de segurança; nenhuma senha em texto puro no banco |
| RNF06 | Autorização | Controle de acesso por perfil (cliente, atendente, admin) em toda operação sensível | Um usuário sem o perfil certo recebe HTTP 403 |
| RNF07 | Privacidade (LGPD) | Os dados do cartão vão direto ao gateway e nunca ficam no nosso banco (só o token); o usuário pode pedir a exclusão da conta, e os pedidos antigos ficam anonimizados | Inspeção do banco; fluxo de exclusão funcionando |
| RNF08 | Extensibilidade | Dá para adicionar um novo meio de pagamento ou canal de notificação sem alterar as regras de negócio existentes | Uma classe nova e o registro dela na Factory |
| RNF09 | Testabilidade | Cobertura mínima de 70% de testes nas regras de negócio, e cada RF com um teste de aceite | Relatório de cobertura |
| RNF10 | Usabilidade | Pedido de um item sem adicionais chega ao pagamento em até 5 toques ou cliques a partir do cardápio; interface responsiva | Teste com usuários |
| RNF11 | Confiabilidade | Se o gateway cair, o pedido não vai para a cozinha sem confirmação e fica "Aguardando pagamento" até o prazo da RN02 | Teste simulando a falha do gateway |
| RNF12 | Auditoria | Toda mudança de status ou de preço fica registrada em log, com usuário (ou sistema) e data/hora | Consulta ao log |
| RNF13 | Portabilidade | O site funciona nos navegadores atuais (Chrome, Firefox, Safari), no computador, Android e iOS | Teste nos dispositivos |

## Regras de negócio

- **RN01:** cada horário de retirada (janela de 10 min) aceita um número máximo de pedidos, definido pelo administrador (padrão: 20).
- **RN02:** um pedido não pago em 10 minutos é cancelado automaticamente.
- **RN03:** o cliente pode cancelar, com estorno integral, somente antes de o pedido entrar em preparo.
- **RN04:** um pedido "Pronto" que não for retirado até o fim do turno vira "Não retirado", sem estorno; o cliente é informado disso antes de pagar.
- **RN05:** o preço é fixado quando a cobrança é gerada; mudanças posteriores não afetam essa cobrança.
- **RN06:** o pedido ocupa uma vaga do horário desde a criação e a libera se for cancelado; só são oferecidos horários com antecedência mínima de 15 minutos (ajustável).
- **RN07:** um pagamento confirmado depois do cancelamento do pedido é estornado.

## Refinamento: cenários de aceite (Dado / Quando / Então)

**RF05 — Pagamento**
- **Dado** um pedido com status "Aguardando pagamento"
- **Quando** o gateway confirma o Pix
- **Então** o status muda para "Pago" e o pedido aparece na fila da cozinha

**RF05 + RNF11 — Gateway fora do ar**
- **Dado** um pedido com status "Aguardando pagamento"
- **Quando** o gateway não responde em 30 s
- **Então** o pedido continua "Aguardando pagamento", não aparece na cozinha e o cliente vê a opção "tentar novamente"

**RF03 — Adicionais**
- **Dado** um X-Burger de R$ 15,00
- **Quando** o cliente adiciona queijo extra (R$ 3,00) e ovo (R$ 2,00)
- **Então** o item custa R$ 20,00 no carrinho

**RF08 — Cancelamento**
- **Dado** um pedido com status "Em preparo"
- **Quando** o cliente abre os detalhes do pedido
- **Então** o botão "Cancelar" não aparece

**RF11 + RNF06 — Acesso de administrador**
- **Dado** um usuário logado com perfil "cliente"
- **Quando** ele chama `POST /api/produtos`
- **Então** a API responde HTTP 403 e nada é gravado

## Ciclo de vida do pedido

```
Aguardando pagamento ──(pagamento confirmado)──► Pago ──► Em preparo ──► Pronto ──► Retirado
        │                                         │            │          │
        │                                         │            │          └──(fim do turno)──► Não retirado
        ▼                                         ▼            ▼
    Cancelado                                 Cancelado     Cancelado
(10 min sem pagar                       (cliente ou cantina, (só a cantina,
 ou desistência)                            com estorno)      com estorno)
```

## Dúvidas em aberto

- [ ] O pagamento em dinheiro na retirada deve existir? (Hoje está fora do escopo.)
- [ ] Qual é o domínio do e-mail institucional (ex.: `@universidade.edu.br`)?
- [ ] Os funcionários terão tablet na cozinha ou vão usar o computador do caixa?

---

[← Descoberta e contexto](discovery.md) · [Índice](README.md) · [Planejamento técnico →](plan.md)
