# Cantina Express — Especificação do Problema e Requisitos

23/11/2026 · @Vinicius · Revisado em 01/12/2026

## 1. O problema

No intervalo entre aulas, alunos e servidores perdem de 15 a 25 minutos na fila da cantina do campus e muitos desistem de comer. O **Cantina Express** é um sistema para pedir e pagar pelo celular ou computador e só ir ao balcão retirar quando o pedido estiver pronto.

Hoje o processo é todo manual:

- O cliente espera na fila para fazer o pedido, pagar e depois espera de novo o preparo.
- O caixa anota pedidos em papel; erros e pedidos trocados são comuns.
- A cozinha não sabe o volume de pedidos antes do pico e produz demais ou de menos.
- O cardápio muda todo dia, mas só é divulgado num quadro na parede.
- O pagamento aceita Pix e cartão por maquininhas de empresas diferentes, sem integração com nada.

**Frase-resumo para a apresentação:** "Queremos tirar a fila da cantina: o aluno pede e paga pelo app, a cozinha recebe o pedido na hora e avisa quando está pronto."

## 2. Objetivo, escopo e atores

**Objetivo:** reduzir o tempo total do cliente na cantina para menos de 5 minutos (só a retirada) e eliminar erros de anotação nos pedidos feitos pelo sistema.

**Dentro do escopo:** cardápio online, carrinho, pedido, pagamento (Pix e cartão de crédito), fila da cozinha, notificações e relatórios de vendas.

**Fora do escopo:** entrega na sala, controle de estoque de matéria-prima, nota fiscal eletrônica, programa de fidelidade e pagamento com dinheiro, VR/VA ou voucher (podem virar versões futuras).

**Premissas:** o atendimento no balcão continua para quem não usa o sistema, e a nota fiscal segue o processo atual da cantina.

| Ator | Quem é | O que faz no sistema |
|---|---|---|
| Cliente | Aluno, professor ou servidor | Consulta o cardápio, faz, paga e cancela pedidos, acompanha o status |
| Atendente/Cozinha | Funcionário da cantina | Vê a fila, muda o status, marca esgotados, cancela pedidos que não podem ser atendidos e confirma a retirada |
| Administrador | Dono ou gerente da cantina | Cadastra produtos, preços, horários e funcionários; vê relatórios |
| Gateway de pagamento | Sistema externo (provedor de Pix, operadora de cartão) | Processa, confirma e estorna pagamentos |
| Serviço de notificação | Sistema externo (e-mail, push) | Entrega avisos ao cliente |

## 3. Requisitos funcionais (RF)

Requisito funcional = **o que** o sistema faz. Cada um tem um critério de aceite verificável, como pede o SDD: a especificação vem antes do código e serve de base para os testes.

| ID | Requisito | Ator | Critério de aceite | Prioridade |
|---|---|---|---|---|
| RF01 | Cadastrar-se e fazer login com e-mail institucional e senha | Cliente | Um e-mail fora do domínio da instituição é recusado, e a conta só é ativada pelo link enviado ao e-mail | Alta |
| RF02 | Consultar o cardápio do dia com nome, foto, preço e disponibilidade | Cliente | Produto esgotado aparece sem botão de compra | Alta |
| RF03 | Montar carrinho e personalizar itens com adicionais pagos (ex.: queijo extra, ovo) | Cliente | O preço do item soma o preço base e cada adicional escolhido | Alta |
| RF04 | Escolher o horário de retirada entre os horários disponíveis | Cliente | Horário lotado ou próximo demais não aparece como opção | Média |
| RF05 | Pagar o pedido por Pix ou cartão de crédito | Cliente | O pedido só vai para a cozinha depois que o gateway confirma o pagamento | Alta |
| RF06 | Acompanhar o status do pedido: Aguardando pagamento → Pago → Em preparo → Pronto → Retirado (ou Cancelado / Não retirado) | Cliente | Uma mudança de status aparece para o cliente em até 5 s | Alta |
| RF07 | Receber notificação quando o pedido ficar pronto, pelo canal escolhido (e-mail ou push) | Cliente | Ao marcar "Pronto", a notificação é enviada pelo canal preferido; sem push disponível, vai por e-mail | Alta |
| RF08 | Cancelar pedido antes de entrar em preparo, com estorno se já estiver pago | Cliente | Pedido "Em preparo" não mostra a opção de cancelar | Média |
| RF09 | Ver a fila de pedidos em ordem de horário de retirada e mudar o status | Atendente | Novo pedido pago aparece na fila sem recarregar a tela | Alta |
| RF10 | Confirmar a retirada pelo código de 4 dígitos do pedido | Atendente | Código errado não permite marcar como retirado; não há dois pedidos em aberto com o mesmo código | Alta |
| RF11 | Cadastrar, editar e desativar produtos, adicionais e preços | Administrador | Cliente e atendente não conseguem acessar essa função | Alta |
| RF12 | Marcar produto como esgotado na hora | Atendente, Administrador | O produto sai do carrinho de quem ainda não pagou, e cobranças em aberto com ele são canceladas | Média |
| RF13 | Gerar relatório de vendas por dia e por produto, exportando em PDF ou CSV | Administrador | O total do relatório bate com a soma dos pagamentos não estornados do período | Média |
| RF14 | Consultar o histórico dos próprios pedidos e repetir um pedido anterior | Cliente | "Repetir" monta o carrinho com os itens e adicionais ainda disponíveis, aos preços atuais | Baixa |
| RF15 | Configurar os horários de retirada, a capacidade de cada um e os turnos | Administrador | A mudança vale para os novos pedidos, sem alterar os já feitos | Média |
| RF16 | Cancelar um pedido pago que não possa ser atendido, informando o motivo | Atendente, Administrador | O cliente é avisado e recebe estorno integral | Média |
| RF17 | Criar e desativar contas de funcionários | Administrador | Funcionário não precisa de e-mail institucional, e conta desativada não entra no sistema | Alta |

## 4. Requisitos não funcionais (RNF)

Requisito não funcional = **como** o sistema deve se comportar (qualidade, limites, tecnologia). Todos têm uma forma de verificação.

| ID | Categoria | Requisito | Como medir |
|---|---|---|---|
| RNF01 | Arquitetura | Sistema cliente-servidor: um site responsivo, usado no computador e no celular, consome uma API REST central; o servidor segue MVC | Regras de negócio validadas no servidor; revisão de código |
| RNF02 | Desempenho | Cardápio carrega em até 2 s, e a API responde em até 500 ms em 95% das requisições, sem contar a espera pelo gateway | Teste de carga |
| RNF03 | Escalabilidade | Suportar 300 usuários simultâneos no pico do intervalo sem erro | Teste de carga com 300 usuários |
| RNF04 | Disponibilidade | 99% de disponibilidade no horário de funcionamento (7h–22h, seg–sáb) | Monitoramento de uptime |
| RNF05 | Segurança | Senhas com hash (bcrypt), comunicação só via HTTPS e autenticação por token (JWT) com expiração | Teste de segurança; banco sem senhas em texto |
| RNF06 | Autorização | Controle de acesso por perfil (cliente, atendente, admin) em toda operação sensível | Usuário sem o perfil exigido recebe HTTP 403 |
| RNF07 | Privacidade (LGPD) | Dados de cartão vão direto ao gateway e nunca ficam no nosso banco (só o token); o usuário pode pedir a exclusão da conta, e os pedidos antigos ficam anonimizados | Inspeção do banco; fluxo de exclusão funcionando |
| RNF08 | Extensibilidade | Adicionar meio de pagamento ou canal de notificação sem alterar as regras de negócio existentes | Uma classe nova e seu registro na Factory |
| RNF09 | Testabilidade | Cobertura mínima de 70% de testes nas regras de negócio; cada RF com teste de aceite | Relatório de cobertura |
| RNF10 | Usabilidade | Pedido de um item sem adicionais chega ao pagamento em até 5 toques a partir do cardápio; interface responsiva | Teste com usuários |
| RNF11 | Confiabilidade | Se o gateway cair, o pedido não vai para a cozinha sem confirmação; fica "Aguardando pagamento" até o prazo da RN02 | Teste simulando falha do gateway |
| RNF12 | Auditoria | Toda mudança de status e de preço é registrada em log, com usuário (ou sistema) e data/hora | Consulta ao log |
| RNF13 | Portabilidade | Funciona nos navegadores atuais (Chrome, Firefox, Safari), no computador, Android e iOS | Teste nos dispositivos |

## 5. Regras de negócio e restrições

- **RN01:** cada horário de retirada (janela de 10 min) aceita um número máximo de pedidos, definido pelo administrador (padrão: 20).
- **RN02:** pedido não pago em 10 minutos é cancelado automaticamente.
- **RN03:** o cliente pode cancelar, com estorno integral, somente antes de o pedido entrar em preparo.
- **RN04:** pedido "Pronto" e não retirado até o fim do turno vira "Não retirado", sem estorno; o cliente é informado disso antes de pagar.
- **RN05:** o preço é fixado quando a cobrança é gerada; mudanças posteriores não afetam essa cobrança.
- **RN06:** o pedido ocupa uma vaga do horário desde a criação e a libera se for cancelado; só são oferecidos horários com antecedência mínima de 15 minutos (ajustável).
- **RN07:** pagamento confirmado depois do cancelamento do pedido é estornado.

**Restrição:** o projeto é acadêmico; os gateways de pagamento serão simulados (sandbox), mas com interfaces diferentes entre si, como na vida real.

## 6. Por que este problema serve para a disciplina

O problema foi escolhido porque cada conceito pedido tem um lugar natural nele. Abaixo está o "onde vai aparecer", caso o professor pergunte.

| Conceito | Onde aparece no Cantina Express | Requisitos ligados |
|---|---|---|
| SDD (Spec-Driven Development) | Este documento é a especificação: requisitos com ID e critério de aceite viram testes antes do código | Todos; RNF09 |
| Cliente-servidor | O site (cliente) conversa com uma API central (servidor) que guarda dados e regras | RNF01 |
| MVC | No servidor: Model (Pedido, Produto), View (respostas JSON), Controller (PedidoController) | RNF01 |
| SOLID – S (Responsabilidade única) | Calcular preço, processar pagamento e notificar ficam em classes separadas | RF03, RF05, RF07 |
| SOLID – O (Aberto/fechado) | Novo pagamento ou notificação entra como nova classe | RNF08 |
| SOLID – L (Substituição de Liskov) | Qualquer meio de pagamento pode substituir outro onde se espera "Pagamento" | RF05 |
| SOLID – I (Segregação de interfaces) | Interfaces pequenas por perfil (cliente não depende de métodos de admin) | RF11, RNF06 |
| SOLID – D (Inversão de dependência) | O serviço de pedidos depende da interface de pagamento, não do Pix ou do cartão concreto | RF05, RNF09 |
| Factory | Criar o objeto de pagamento (Pix/cartão) ou de notificação (e-mail/push) conforme a escolha do usuário | RF05, RF07 |
| Singleton | Uma instância por servidor para a configuração e para o gerenciador de conexões do banco | RNF01 |
| Decorator | Adicionais do lanche (queijo extra, ovo) "embrulham" o item e somam ao preço | RF03 |
| Adapter | Cada gateway externo tem uma API diferente; o adapter traduz para a nossa interface única | RF05, Restrição |
| Proxy | Proxy de proteção verifica o perfil antes das funções de admin; proxy de cache guarda o cardápio e é limpo quando preço ou disponibilidade mudam | RF02, RF11, RF12, RNF02, RNF06 |

## 7. Perguntas prováveis do professor (para todo o grupo estudar)

1. **Qual é o problema, em uma frase?** Filas longas na cantina; o sistema permite pedir e pagar antes e só retirar.
2. **Qual a diferença entre requisito funcional e não funcional?** Funcional diz o que o sistema faz (ex.: RF05, pagar por Pix). Não funcional diz como ele deve ser: rápido, seguro, disponível (ex.: RNF02, resposta em 500 ms).
3. **"O sistema deve ser seguro" é um bom requisito?** Não, é vago e não dá para testar. Por isso o RNF05 diz exatamente o quê: hash bcrypt, HTTPS e JWT com expiração.
4. **O que é SDD e como vocês aplicaram?** Desenvolvimento guiado por especificação: primeiro se escreve a especificação com critérios de aceite, depois o código. Cada RF tem um critério que vira teste.
5. **Por que cliente-servidor e não um sistema só local?** Clientes, cozinha e administrador usam dispositivos diferentes e precisam ver os mesmos dados em tempo real; um servidor central garante isso.
6. **Por que o RF05 diz que o pedido só vai à cozinha depois da confirmação?** Para a cantina não preparar comida que não foi paga. O RNF11 cobre o caso de o gateway cair.
7. **Onde entra o Adapter? E por que não só uma Factory?** A Factory escolhe qual pagamento criar; o Adapter faz uma API externa diferente se encaixar na nossa interface. Um resolve "qual", o outro resolve "como conversar".
8. **Por que Decorator nos adicionais e não herança?** Com herança precisaríamos de uma classe para cada combinação (X-Burger com ovo, com ovo e bacon...). O Decorator combina adicionais em tempo de execução.
9. **Singleton não é considerado má prática?** Pode ser, se usado para tudo. Usamos só para configuração e conexão com o banco, onde várias instâncias desperdiçariam conexões ou divergiriam na configuração.
10. **O que fica fora do escopo e por quê?** Entrega, estoque, nota fiscal, fidelidade e outros meios de pagamento. Deixamos o escopo do tamanho que dá para entregar no semestre.
11. **Como vocês sabem que o sistema resolveu o problema?** Pelo objetivo mensurável: tempo do cliente na cantina abaixo de 5 minutos e nenhum erro de anotação nos pedidos feitos pelo sistema.

**Dica para a apresentação:** dividam as seções entre os membros, mas cada um deve conseguir explicar a diferença RF × RNF e dar um exemplo de cada padrão com o cardápio ou o pagamento.

## Histórico de revisão (01/12/2026)

| Mudança | Motivo |
|---|---|
| RF15, RF16 e RF17 criados | Horários e funcionários não tinham requisito, e faltava tratar pedido pago que não pode ser atendido |
| RN03 reescrita | Divergia do RF08 sobre cancelar com o pedido em preparo |
| RN06 e RN07 criadas | Faltavam a ocupação de vagas e o pagamento atrasado |
| RF06 com todos os status | "Cancelado" e "Não retirado" eram usados sem estar na lista |
| RF01, RF07, RF10, RF12, RF13, RF14 detalhados | Cobrir situações reais de uso |
| RNF01, RNF02, RNF07, RNF08, RNF10, RNF11 ajustados | Tornar as metas possíveis de cumprir e medir |
| Singleton e cache do cardápio ajustados | Singleton não garante escalabilidade, e cache desatualizado contrariava o RF12 |
