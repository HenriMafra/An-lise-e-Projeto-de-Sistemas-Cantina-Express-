# Cantina Express — 3. Planejamento técnico

> Etapa 3 de 4 do SDD · [← Especificação e refinamento](specs.md) · [Índice](README.md) · [Divisão em tarefas →](tasks.md)

## Stack sugerida

| Camada | Tecnologia | Por quê |
| --- | --- | --- |
| Servidor (API) | Node.js + TypeScript + Express | Tipagem com interfaces deixa os padrões de projeto explícitos |
| Banco de dados | PostgreSQL + Prisma (ORM) | Relacional, adequado para pedidos e pagamentos |
| Cliente web | React + TypeScript | Responsivo; também serve para a tela da cozinha |
| Tempo real | WebSocket (Socket.IO) | Atualização da fila e do status sem recarregar (RF06, RF09) |
| Testes | Vitest + Supertest *(planejado: Jest — trocado, ver ADR-07)* | Testes unitários e de aceite da API (RNF09) |
| Autenticação | JWT + bcrypt | RNF05 |

> A stack é uma sugestão; os conceitos valem também para Java/Spring, Python/Django etc.
>
> **Stack implementada:** a lista completa (com versões e o motivo de cada escolha) está no [README](../../README.md#stack) e nas [ADRs](../adr/README.md).

## Arquitetura cliente-servidor

```
┌────────────────────┐     HTTPS / REST + WebSocket     ┌──────────────────────────────┐
│  CLIENTES          │ ───────────────────────────────► │  SERVIDOR (API - MVC)        │
│  - Site do cliente │                                  │  Routes → Controllers        │
│  - Tela da cozinha │ ◄─────────────────────────────── │        → Services            │
│  - Painel admin    │          JSON / eventos          │        → Repositories/Models │
└────────────────────┘                                  └──────┬───────────┬───────────┘
                                                               │           │
                                                    ┌──────────▼───┐  ┌────▼───────────────┐
                                                    │ PostgreSQL   │  │ Serviços externos  │
                                                    │              │  │ - Gateway Pix      │
                                                    └──────────────┘  │ - Gateway Cartão   │
                                                                      │ - E-mail / Push    │
                                                                      └────────────────────┘
```

- O **cliente** só exibe dados e envia ações. Toda regra de negócio fica no **servidor** (RNF01).
- O servidor é a única fonte da verdade: cliente, cozinha e admin veem os mesmos dados.

## MVC no servidor

| Camada | Responsabilidade | Exemplos |
| --- | --- | --- |
| **Model** | Entidades, regras de domínio e acesso a dados | `Pedido`, `Produto`, `Usuario`, `PedidoRepository` |
| **View** | Representação da resposta (JSON da API e telas React) | `PedidoView.toJSON()`, componentes React |
| **Controller** | Recebe a requisição, valida e chama o service certo | `PedidoController`, `ProdutoController` |
| Service (apoio) | Orquestra os casos de uso, deixando o controller enxuto | `PedidoService`, `PagamentoService` |

## Estrutura de pastas

```
cantina-express/
├── server/
│   ├── src/
│   │   ├── config/          # Config (Singleton), conexão com o banco (Singleton)
│   │   ├── models/          # Entidades e repositórios (M)
│   │   ├── views/           # Formatação das respostas JSON (V)
│   │   ├── controllers/     # Controllers (C)
│   │   ├── services/        # Casos de uso
│   │   ├── payments/        # Interface Pagamento, Adapters dos gateways, Factory
│   │   ├── notifications/   # Interface Notificador, implementações, Factory
│   │   ├── menu/            # Itens e Decorators de adicionais
│   │   ├── proxies/         # Proxy de proteção e Proxy de cache
│   │   ├── middlewares/     # Autenticação JWT
│   │   └── routes/
│   └── tests/
│       ├── unit/
│       └── acceptance/      # Um arquivo por RF
└── client/
    └── src/
        ├── pages/           # Cardápio, Carrinho, Pedido, Cozinha, Admin
        ├── components/
        └── services/        # Chamadas à API
```

## Modelo de dados (resumo)

| Entidade | Campos principais | Relações |
| --- | --- | --- |
| Usuario | id, nome, email, senhaHash, perfil (CLIENTE/ATENDENTE/ADMIN), canalNotificacao, emailConfirmado, ativo | 1 Usuario → N Pedidos |
| Turno | id, nome, fim | 1 Turno → N HorariosRetirada |
| HorarioRetirada | id, turnoId, inicio, capacidade | 1 HorarioRetirada → N Pedidos |
| Produto | id, nome, preco, fotoUrl, ativo, esgotado | N Produtos ↔ N Adicionais |
| Adicional | id, nome, preco | |
| Pedido | id, usuarioId, horarioId, status, total, codigoRetirada, motivoCancelamento, criadoEm | 1 Pedido → N ItensPedido; 1 Pedido → N Pagamentos (tentativas) |
| ItemPedido | id, pedidoId, produtoId, precoUnitario, adicionais[], quantidade | |
| Pagamento | id, pedidoId, metodo (PIX/CARTAO), status, tokenGateway, valor | |
| LogAuditoria | id, usuarioId, acao, entidade, dataHora | RNF12 |

## Endpoints da API

| Método | Rota | Perfil | RF |
| --- | --- | --- | --- |
| POST | `/api/auth/cadastro` | Público | RF01 |
| GET | `/api/auth/confirmar-email` | Público (link com token) | RF01 |
| POST | `/api/auth/login` | Público | RF01 |
| GET | `/api/cardapio` | Cliente | RF02 |
| GET | `/api/horarios-disponiveis` | Cliente | RF04 |
| POST | `/api/pedidos` | Cliente | RF03, RF04 |
| POST | `/api/pedidos/:id/pagamento` | Cliente | RF05 |
| POST | `/api/pagamentos/webhook/:gateway` | Gateway | RF05 |
| GET | `/api/pedidos/:id` | Cliente | RF06 |
| DELETE | `/api/pedidos/:id` | Cliente | RF08 |
| GET | `/api/pedidos/meus` | Cliente | RF14 |
| GET | `/api/cozinha/fila` | Atendente | RF09 |
| PATCH | `/api/cozinha/pedidos/:id/status` | Atendente | RF06, RF07, RF09 |
| POST | `/api/cozinha/pedidos/:id/retirada` | Atendente | RF10 |
| POST/PUT/DELETE | `/api/produtos` | Admin | RF11 |
| PATCH | `/api/produtos/:id/esgotado` | Atendente, Admin | RF12 |
| GET | `/api/relatorios/vendas?formato=pdf\|csv` | Admin | RF13 |
| POST/PUT/DELETE | `/api/horarios` e `/api/turnos` | Admin | RF15 |
| POST | `/api/cozinha/pedidos/:id/cancelamento` | Atendente, Admin | RF16 |
| POST/PATCH | `/api/funcionarios` | Admin | RF17 |

## Padrões de projeto

| Padrão | Tipo | Onde é usado | Problema que resolve | Requisitos |
| --- | --- | --- | --- | --- |
| **Factory** | Criacional | `PagamentoFactory`, `NotificadorFactory` | Cria o pagamento (Pix/cartão) ou a notificação (e-mail/push) certa sem `if/else` espalhado | RF05, RF07, RNF08 |
| **Singleton** | Criacional | `Config`, `Database` | Garante, em cada servidor, uma única configuração e um único gerenciador de conexões com o banco | RNF01 |
| **Decorator** | Estrutural | `QueijoExtra`, `Ovo`, `Bacon` envolvendo um `ItemCardapio` | Combina adicionais em tempo de execução sem uma classe para cada combinação | RF03 |
| **Adapter** | Estrutural | `PixGatewayAdapter`, `CartaoGatewayAdapter` | Cada gateway externo tem uma API diferente; o adapter traduz para a interface `Pagamento` | RF05 |
| **Proxy** | Estrutural | `ProdutoServiceProtectionProxy`, `CardapioCacheProxy` | Verifica o perfil antes das ações de admin; guarda o cardápio em cache | RF02, RF11, RNF02, RNF06 |

> Observação: Factory e Singleton são padrões **criacionais**; Decorator, Adapter e Proxy são **estruturais**.

### Esboços em TypeScript

**Adapter + Factory (pagamento)**

```ts
// Interface única que o sistema conhece (DIP)
export interface Pagamento {
  cobrar(pedidoId: string, valor: number): Promise<ResultadoPagamento>;
  estornar(pagamentoId: string): Promise<void>;
}

// API externa com formato diferente (não podemos alterar)
class PixProviderSDK {
  gerarCobrancaPix(dados: { txid: string; valorCentavos: number }) { /* ... */ }
}

// Adapter: traduz a nossa interface para a API do provedor
export class PixGatewayAdapter implements Pagamento {
  constructor(private sdk: PixProviderSDK) {}
  async cobrar(pedidoId: string, valor: number) {
    const r = await this.sdk.gerarCobrancaPix({ txid: pedidoId, valorCentavos: Math.round(valor * 100) });
    return { status: 'PENDENTE', referencia: r.txid };
  }
  async estornar(pagamentoId: string) { /* ... */ }
}

// Factory: escolhe a implementação (OCP: um método novo = um registro novo)
export class PagamentoFactory {
  private static registro: Record<string, () => Pagamento> = {
    PIX: () => new PixGatewayAdapter(new PixProviderSDK()),
    CARTAO: () => new CartaoGatewayAdapter(new CartaoProviderSDK()),
  };
  static criar(metodo: string): Pagamento {
    const fabrica = this.registro[metodo];
    if (!fabrica) throw new Error(`Método de pagamento não suportado: ${metodo}`);
    return fabrica();
  }
}
```

**Decorator (adicionais)**

```ts
export interface ItemCardapio {
  descricao(): string;
  preco(): number;
}

export class Lanche implements ItemCardapio {
  constructor(private nome: string, private valor: number) {}
  descricao() { return this.nome; }
  preco() { return this.valor; }
}

abstract class AdicionalDecorator implements ItemCardapio {
  constructor(protected item: ItemCardapio) {}
  abstract descricao(): string;
  abstract preco(): number;
}

export class QueijoExtra extends AdicionalDecorator {
  descricao() { return `${this.item.descricao()} + queijo extra`; }
  preco() { return this.item.preco() + 3; }
}

// new Ovo(new QueijoExtra(new Lanche('X-Burger', 15))).preco() === 20
```

**Singleton (configuração)**

```ts
export class Config {
  private static instancia: Config;
  private constructor(readonly jwtSecret = process.env.JWT_SECRET!, readonly dbUrl = process.env.DATABASE_URL!) {}
  static get(): Config {
    if (!Config.instancia) Config.instancia = new Config();
    return Config.instancia;
  }
}
```

**Proxy (proteção)**

```ts
export interface ProdutoService {
  criar(dados: NovoProduto, usuario: Usuario): Promise<Produto>;
}

export class ProdutoServiceProtectionProxy implements ProdutoService {
  constructor(private real: ProdutoService) {}
  async criar(dados: NovoProduto, usuario: Usuario) {
    if (usuario.perfil !== 'ADMIN') throw new AcessoNegadoError(); // → HTTP 403
    return this.real.criar(dados, usuario);
  }
}
```

## Princípios SOLID aplicados

| Princípio | Aplicação no projeto |
| --- | --- |
| **S** — Responsabilidade única | `CalculadoraPreco`, `PagamentoService` e `NotificacaoService` são classes separadas; o controller só recebe e responde |
| **O** — Aberto/fechado | Um novo meio de pagamento ou de notificação = uma classe nova registrada na Factory, sem editar as existentes (RNF08) |
| **L** — Substituição de Liskov | Qualquer `Pagamento` (Pix, cartão, mock de teste) pode ser usado onde se espera `Pagamento` sem quebrar o `PedidoService` |
| **I** — Segregação de interfaces | Interfaces pequenas: `Notificador` só tem `enviar()`; quem só lê o cardápio não depende dos métodos de admin |
| **D** — Inversão de dependência | `PedidoService` recebe `Pagamento` e `Notificador` pelo construtor (injeção de dependência), o que permite usar mocks nos testes (RNF09) |

## Decisões técnicas (ADRs resumidos)

| # | Decisão | Alternativa descartada | Motivo |
| --- | --- | --- | --- |
| ADR-01 | API REST + WebSocket | Só polling HTTP | RF06 pede atualização em até 5 s sem sobrecarregar o servidor |
| ADR-02 | Pagamento confirmado por webhook | Cliente avisando que pagou | Segurança: só o gateway confirma o pagamento (RF05, RNF11) |
| ADR-03 | Guardar só o token do cartão | Guardar o número do cartão | LGPD e PCI (RNF07) |
| ADR-04 | Cache do cardápio por até 60 s (Proxy), limpo quando preço ou disponibilidade mudam | Consultar o banco a cada acesso | RNF02 e RNF03 no pico do intervalo, sem contrariar o RF12 |

---

[← Especificação e refinamento](specs.md) · [Índice](README.md) · [Divisão em tarefas →](tasks.md)
