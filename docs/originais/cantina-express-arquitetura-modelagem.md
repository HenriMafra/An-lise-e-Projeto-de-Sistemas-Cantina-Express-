# Cantina Express — Arquitetura e Modelagem

Segunda entrega. Dá continuidade ao documento "Especificação do Problema e Requisitos", usando os mesmos IDs de requisitos (RF, RNF) e regras de negócio (RN).

## 1. Arquitetura

Sistema cliente-servidor (RNF01). Os clientes web e celular usam uma API REST central, e o servidor segue o padrão MVC. Para atender ao "site ou app", usamos um único site responsivo, que funciona nos dois (RNF13).

```mermaid
flowchart TB
    CLI["Cliente web em React: cliente, cozinha e administrador"]
    subgraph SRV["Servidor em Node.js com Express"]
        CT["Controllers"]
        SV["Services: regras de negócio"]
        MD["Models e repositórios"]
        VW["Views: respostas JSON"]
        CT --> SV --> MD
        CT --> VW
    end
    DB[("PostgreSQL")]
    GW["Gateways Pix e cartão (simulados)"]
    NT["E-mail e push"]
    CLI -->|"HTTPS: REST e WebSocket"| CT
    MD --> DB
    SV <--> GW
    SV --> NT
```

| Camada | Responsabilidade | Exemplos |
|---|---|---|
| Model | Entidades e acesso a dados | Pedido, Produto, Usuario |
| View | Formato das respostas | JSON da API |
| Controller | Receber, validar e encaminhar | PedidoController, ProdutoController |
| Service | Regras de negócio | PedidoService, PagamentoService |

O WebSocket atualiza a fila e o status sem recarregar a página (RF06, RF09).

## 2. Casos de uso

```mermaid
flowchart LR
    CL(["Cliente"])
    AT(["Atendente/Cozinha"])
    AD(["Administrador"])
    GW(["Gateway de pagamento"])
    SN(["Serviço de notificação"])

    AT --- U11("Cancelar pedido sem condição de atender - RF16")
    AD --- U11
    AD --- U12("Configurar horários e funcionários - RF15, RF17")
    CL --- U1("Cadastrar e entrar - RF01")
    CL --- U2("Consultar cardápio - RF02")
    CL --- U3("Montar carrinho e escolher horário - RF03, RF04")
    CL --- U4("Pagar pedido - RF05")
    CL --- U5("Acompanhar, cancelar e repetir - RF06, RF08, RF14")

    AT --- U6("Ver fila e mudar status - RF09")
    AT --- U7("Confirmar retirada - RF10")
    AT --- U8("Marcar esgotado - RF12")

    AD --- U8
    AD --- U9("Manter produtos e preços - RF11")
    AD --- U10("Gerar relatório de vendas - RF13")

    U4 --- GW
    U6 --- SN
```

O envio de notificação quando o pedido fica pronto corresponde ao RF07.

### Caso de uso principal: fazer um pedido

**Ator:** cliente. **Pré-condição:** estar autenticado.

1. O cliente consulta o cardápio do dia.
2. Monta o carrinho, com os adicionais.
3. Escolhe um horário de retirada com vaga.
4. O sistema cria o pedido como *Aguardando pagamento*.
5. O cliente paga por Pix ou cartão de crédito.
6. O gateway confirma, o pedido passa a *Pago* e entra na fila da cozinha.
7. A cozinha prepara e marca como *Pronto*, e o cliente é notificado.
8. O cliente informa o código de 4 dígitos e o pedido passa a *Retirado*.

**Fluxos alternativos:**

- Produto esgotado: sai do carrinho de quem ainda não pagou.
- Pedido já pago que não pode ser atendido: a cantina cancela, avisa o cliente e estorna.
- Horário lotado ou próximo demais: não aparece como opção.
- Gateway fora do ar: o pedido continua aguardando e o cliente pode tentar de novo.
- Sem pagamento em 10 minutos: o pedido é cancelado.

## 3. Diagrama de classes (domínio)

```mermaid
classDiagram
    class Usuario {
        nome
        email
        senhaHash
        perfil
        canalNotificacao
        ativo
    }
    class Pedido {
        status
        total
        codigoRetirada
        motivoCancelamento
        criadoEm
        calcularTotal()
        cancelar()
    }
    class ItemPedido {
        quantidade
        precoUnitario
        subtotal()
    }
    class Produto {
        nome
        preco
        fotoUrl
        ativo
        esgotado
    }
    class Adicional {
        nome
        preco
    }
    class HorarioRetirada {
        inicio
        capacidade
        temVaga()
    }
    class Pagamento {
        metodo
        status
        valor
        tokenGateway
    }

    class Turno {
        nome
        fim
    }

    Turno "1" --> "*" HorarioRetirada
    Usuario "1" --> "*" Pedido
    HorarioRetirada "1" --> "*" Pedido
    Pedido "1" *-- "1..*" ItemPedido
    Pedido "1" --> "0..*" Pagamento
    ItemPedido "*" --> "1" Produto
    ItemPedido "*" --> "*" Adicional
    Produto "*" --> "*" Adicional
```

## 4. Padrões de projeto

| Padrão | Onde é usado | Para quê | Requisitos |
|---|---|---|---|
| Factory | PagamentoFactory, NotificadorFactory | Criar o tipo certo de pagamento ou notificação | RF05, RF07, RNF08 |
| Adapter | PixGatewayAdapter, CartaoGatewayAdapter | Traduzir a API de cada gateway para uma interface única | RF05 |
| Decorator | QueijoExtra, Ovo | Somar adicionais ao item sem criar uma classe por combinação | RF03 |
| Singleton | Config, Database | Uma configuração e um gerenciador de conexões por servidor | RNF01 |
| Proxy | Proteção por perfil e cache do cardápio, limpo a cada mudança | Barrar acesso indevido e acelerar a consulta | RF12, RNF02, RNF06 |

```mermaid
classDiagram
    class Pagamento {
        <<interface>>
        cobrar()
        estornar()
    }
    class PixGatewayAdapter
    class CartaoGatewayAdapter
    class PagamentoFactory {
        criar(metodo)
    }
    Pagamento <|.. PixGatewayAdapter
    Pagamento <|.. CartaoGatewayAdapter
    PagamentoFactory ..> Pagamento : cria

    class ItemCardapio {
        <<interface>>
        preco()
    }
    class Lanche
    class AdicionalDecorator
    class QueijoExtra
    class Ovo
    ItemCardapio <|.. Lanche
    ItemCardapio <|.. AdicionalDecorator
    AdicionalDecorator o-- ItemCardapio
    AdicionalDecorator <|-- QueijoExtra
    AdicionalDecorator <|-- Ovo
```

**SOLID:** preço, pagamento e notificação ficam em classes separadas (S). Um novo meio de pagamento é uma classe nova (O). Qualquer implementação de Pagamento substitui outra (L). As interfaces são pequenas (I). O PedidoService depende da interface, não do Pix ou do cartão (D).

## 5. Modelo de dados

```mermaid
erDiagram
    USUARIO ||--o{ PEDIDO : faz
    PRODUTO ||--o{ ITEM_PEDIDO : "esta em"
    HORARIO_RETIRADA ||--o{ PEDIDO : agenda
    PEDIDO ||--|{ ITEM_PEDIDO : contem
    PEDIDO ||--o{ PAGAMENTO : recebe
    PRODUTO ||--o{ PRODUTO_ADICIONAL : permite
    ADICIONAL ||--o{ PRODUTO_ADICIONAL : usado_em
    ITEM_PEDIDO ||--o{ ITEM_ADICIONAL : leva
    ADICIONAL ||--o{ ITEM_ADICIONAL : escolhido
    USUARIO ||--o{ LOG_AUDITORIA : gera
    TURNO ||--o{ HORARIO_RETIRADA : agrupa
```

| Tabela | Campos |
|---|---|
| USUARIO | id, nome, email, senha_hash, perfil, canal_notificacao, email_confirmado, ativo |
| TURNO | id, nome, fim |
| PRODUTO | id, nome, preco, foto_url, ativo, esgotado |
| ADICIONAL | id, nome, preco, ativo |
| PRODUTO_ADICIONAL | produto_id, adicional_id |
| HORARIO_RETIRADA | id, turno_id, inicio, capacidade |
| PEDIDO | id, usuario_id, horario_id, status, total, codigo_retirada, motivo_cancelamento, criado_em |
| ITEM_PEDIDO | id, pedido_id, produto_id, quantidade, preco_unitario |
| ITEM_ADICIONAL | item_id, adicional_id, preco |
| PAGAMENTO | id, pedido_id, metodo, status, valor, token_gateway |
| LOG_AUDITORIA | id, usuario_id, acao, entidade, data_hora |

Os preços são copiados para o pedido, preservando o histórico. Dados de cartão não são armazenados (RNF07).

## 6. Estados do pedido

```mermaid
stateDiagram-v2
    state "Aguardando pagamento" as Aguardando
    state "Em preparo" as Preparo
    state "Não retirado" as NaoRetirado

    [*] --> Aguardando
    Aguardando --> Pago : gateway confirma
    Aguardando --> Cancelado : 10 min sem pagar ou desistência
    Pago --> Preparo : cozinha inicia
    Pago --> Cancelado : cliente ou cantina cancela, com estorno
    Preparo --> Cancelado : cantina cancela, com estorno
    Preparo --> Pronto : preparo concluído
    Pronto --> Retirado : código correto
    Pronto --> NaoRetirado : fim do turno, sem estorno
    Cancelado --> [*]
    Retirado --> [*]
    NaoRetirado --> [*]
```

| Regra | Como é aplicada |
|---|---|
| RN01 | Capacidade por janela de 10 minutos configurável (padrão: 20) |
| RN02 | Uma tarefa automática cancela pedidos sem pagamento após 10 minutos |
| RN03 | O botão de cancelar do cliente some quando o pedido entra em preparo |
| RN04 | No fim do turno, pedidos prontos viram "Não retirado"; o aviso aparece antes do pagamento |
| RN05 | O preço é fixado quando a cobrança é gerada |
| RN06 | A vaga é ocupada na criação e liberada no cancelamento; antecedência mínima de 15 minutos |
| RN07 | Pagamento confirmado após o cancelamento é estornado |

## 7. Sequência: pedido com pagamento

```mermaid
sequenceDiagram
    actor C as Cliente
    participant W as Web
    participant A as API
    participant G as Gateway
    actor K as Cozinha

    C->>W: confirma carrinho e horário
    W->>A: cria pedido
    A->>G: cria cobrança
    G-->>A: dados do pagamento
    A-->>W: exibe Pix ou cartão
    C->>G: paga
    G->>A: confirma (webhook)
    A-->>K: pedido entra na fila
    K->>A: marca como pronto
    A-->>W: notifica o cliente
    C->>K: informa o código
    K->>A: confirma a retirada
```

## 8. Como a arquitetura atende os requisitos não funcionais

| RNF | Meta | Solução |
|---|---|---|
| RNF01 | Cliente-servidor e MVC | Regras de negócio só no servidor |
| RNF02 | Cardápio em 2 s e API em 500 ms (95%) | Cache do cardápio e índices no banco |
| RNF03 | 300 usuários simultâneos | API sem sessão em memória, validada por teste de carga |
| RNF04 | 99% de disponibilidade | Hospedagem com monitoramento |
| RNF05 | Senhas e comunicação seguras | bcrypt, HTTPS e JWT com expiração |
| RNF06 | Acesso por perfil | Proxy de proteção, com erro 403 |
| RNF07 | LGPD | Só o token do gateway; exclusão de conta com pedidos anonimizados |
| RNF08 | Extensibilidade | Factory e interfaces |
| RNF09 | 70% de cobertura | Testes automatizados com Jest |
| RNF10 | Item sem adicionais até o pagamento em 5 toques | Validar no protótipo das telas |
| RNF11 | Falha do gateway | Pedido só vai à cozinha após o webhook |
| RNF12 | Auditoria | Tabela LOG_AUDITORIA |
| RNF13 | Portabilidade | Site responsivo nos navegadores atuais |

## 9. Próximas entregas

1. Protótipo das telas.
2. Login, cardápio e carrinho.
3. Pedido, pagamento simulado e tela da cozinha.
4. Notificações, relatórios e testes.
