# Semana 3 — Pedidos, pagamento e cozinha

> Branch: `semana-3` · [Plano das 4 semanas](../ROADMAP.md) · Fases 3 e 4 do [SDD/tasks](../sdd/tasks.md)

## Objetivo

Entregar o **caso de uso principal de ponta a ponta**: o cliente escolhe o horário, paga por Pix ou cartão, o
pedido aparece na cozinha **só depois da confirmação do gateway**, a cozinha prepara, marca como pronto, o
cliente vê na hora e retira com o código de 4 dígitos.

## O que foi entregue

| Requisito / regra | Como foi atendido | Onde | Teste |
|---|---|---|---|
| RF04 Horário de retirada | Janelas de 10 min calculadas dos turnos; lotadas e próximas demais não aparecem | `domain/JanelasRetirada.ts`, `services/TurnoService.ts` | `rf04-rf15-horarios.test.ts` |
| RF05 Pix e cartão | Interface única + Adapters + Factory; confirmação **só por webhook** | `payments/*`, `PedidoService.pagar/processarEventoPagamento` | `rf05-pagamento.test.ts`, `unit/pagamento.test.ts` |
| RF06 Status do pedido | Máquina de estados + WebSocket (cliente vê em < 1 s) | `domain/StatusPedido.ts`, `realtime/TempoReal.ts`, `pages/Pedido.tsx` | `unit/dominio-pedido.test.ts` |
| RF08 Cancelar (cliente) | Só antes do preparo; estorno se pago; botão some em "Em preparo" | `PedidoService.cancelarPeloCliente` | `rf08-cancelamento.test.ts` |
| RF09 Fila da cozinha | Ordenada por horário de retirada; aparece sem recarregar | `PedidoService.fila`, `pages/Cozinha.tsx` | `rf09-…-cozinha.test.ts` |
| RF10 Retirada por código | Código de 4 dígitos, único entre pedidos abertos (índice parcial); a cozinha não vê o código | `confirmarRetirada`, migration, `PedidoView.paraCozinha` | idem |
| RF12 Esgotado (parte 2) | Cobranças em aberto com o produto são canceladas (ouvinte do evento) | `container.ts`, `cancelarAbertosComProduto` | idem |
| RF15 Turnos e capacidade | CRUD de turnos (admin); vale só para novos pedidos | `TurnoService`, `pages/admin/Turnos.tsx` | `rf04-rf15-horarios.test.ts` |
| RF16 Cancelar (cantina) | Motivo obrigatório + estorno integral | `cancelarPelaCantina` | `rf09-…-cozinha.test.ts` |
| RN01 Capacidade por janela | Padrão 20; `SELECT … FOR UPDATE` evita estourar com pedidos simultâneos | `PedidoService.criar` | teste de concorrência (10 clientes) |
| RN02 10 min para pagar | Agendador cancela e libera a vaga | `jobs/Agendador.ts` | `rf08-cancelamento.test.ts` |
| RN03 Cancelar antes do preparo | `clientePodeCancelar()` | `domain/StatusPedido.ts` | unit + aceite |
| RN05 Preço fixado | Nome e preço copiados para `item_pedido` | `schema.prisma` | `rf05-pagamento.test.ts` |
| RN06 Vaga ocupada na criação | Contam todos os pedidos não cancelados; antecedência de 15 min | `TurnoService.disponiveis` | `rf04-…` |
| RN07 Pagamento atrasado | Pagamento confirmado em pedido cancelado → estorno automático | `processarEventoPagamento` | `rf05-pagamento.test.ts` |
| RNF08 Extensibilidade | Novo meio de pagamento = nova classe + `registrar()` | `PagamentoFactory` | `unit/pagamento.test.ts` (VR fictício) |
| RNF11 Gateway fora do ar | Prazo de 30 s → 503 "tente novamente"; pedido continua aguardando; estornos refeitos depois | `payments/adapters.ts` | `rf05-…`, `rf08-…` |

**Testes:** 77 (unitários + aceite), incluindo concorrência, webhook falso, webhook repetido e gateway fora do ar.

## Como o pagamento funciona (explique com este desenho)

```mermaid
sequenceDiagram
    actor C as Cliente
    participant W as Site
    participant A as API (PedidoService)
    participant F as PagamentoFactory
    participant AD as PixGatewayAdapter
    participant G as Provedor Pix (externo)
    actor K as Cozinha

    C->>W: Confirmar e pagar
    W->>A: POST /pedidos (itens, horário)
    A->>A: calcula preço (Decorator), trava a vaga (FOR UPDATE)
    A-->>W: pedido AGUARDANDO_PAGAMENTO + código
    W->>A: POST /pedidos/:id/pagamento {PIX}
    A->>F: criar("PIX")
    F-->>A: PixGatewayAdapter
    A->>AD: cobrar(17,00)
    AD->>G: criarCobranca({valor:{original:"17.00"}})
    G-->>AD: txid + copia e cola
    A-->>W: copia e cola
    C->>G: paga no app do banco
    G->>A: webhook assinado {pix:[{txid}]}
    A->>AD: interpretarWebhook (confere HMAC)
    A->>A: pagamento CONFIRMADO, pedido PAGO
    A-->>K: evento → WebSocket → fila
    A-->>W: evento → WebSocket → "Pago"
```

## Padrões de projeto desta semana

| Padrão | Arquivo | Explique assim |
|---|---|---|
| **Adapter** | `payments/adapters.ts` | O Pix fala "valor.original = '17.00'" e webhook `{pix:[…]}`; o cartão fala `amount: 1700` e `payment_intent.succeeded`. Cada adapter traduz para a **nossa** interface `GatewayPagamento` (`cobrar`, `estornar`, `interpretarWebhook`) |
| **Factory** | `payments/PagamentoFactory.ts` | Recebe "PIX" ou "CARTAO" e devolve o adapter certo. Novo meio = `registrar('VR', () => new VrAdapter())` (OCP) |
| **Observer** | `events/EventBus.ts` + `realtime/TempoReal.ts` | `PedidoService` publica `pedido.status_alterado`; o WebSocket escuta e avisa cliente e cozinha. Na Semana 4, notificação e auditoria são só novos ouvintes |
| **State (máquina de estados)** | `domain/StatusPedido.ts` | Tabela `TRANSICOES` diz o que pode virar o quê; tudo passa por `transicionar()` |
| **Injeção de dependência** | `container.ts` | `PedidoService` recebe Factory, Relógio e EventBus prontos; nos testes, o relógio é fixo e o webhook é entregue sem rede |

**SOLID:** S — calcular preço, cobrar e notificar estão em classes separadas. O — novo meio de pagamento não altera
o `PedidoService`. L — Pix e cartão são intercambiáveis onde se espera `GatewayPagamento`. I — `GatewayPagamento`
tem só 3 métodos. D — `PedidoService` depende de `GatewayPagamento`/`Relogio`, não de classes concretas.

## Os gateways são simulados — e por que isso é honesto

O projeto é acadêmico (restrição definida na Semana 1): não há conta em banco. Os "provedores" (`payments/sandbox/`) imitam
APIs reais **com formatos diferentes entre si** (Pix no padrão do Banco Central; cartão no estilo das operadoras),
assinam os webhooks com HMAC e podem ser colocados "fora do ar" para demonstrar o RNF11. Para ir para produção,
troca-se o SDK simulado pelo SDK real do provedor dentro do adapter — **nenhuma regra de negócio muda**.

## Roteiro da demonstração (7 min)

Use duas janelas: **aluno** (celular/janela estreita) e **cozinha** (`cozinha@cantina.local`).

1. Aluno: adiciona X-Burger + bacon → carrinho → horário já vem selecionado → "Confirmar e pagar" (≤ 5 toques — RNF10).
2. Tela do pedido: "Aguardando pagamento", contador de 10 min, Pix copia e cola. **Mostre a cozinha vazia** (RF05).
3. "Simular pagamento no banco" → o aluno vê "Pago" e o código; **a cozinha recebe o pedido sem recarregar** (RF06, RF09).
4. Cozinha: "Iniciar preparo" → o botão "Cancelar" some para o aluno (RF08). "Marcar como pronto" → aluno vê "🎉 pronto".
5. Cozinha digita código errado → recusado; código certo → "Retirado" (RF10).
6. RNF11: admin chama `POST /api/sandbox/falhas {"pix":true}` (ou rode o teste) → novo pagamento dá "tente novamente"
   e o pedido continua aguardando.
7. Rodar `npm test` (77 testes) e mostrar o teste de concorrência da capacidade.

> Apresentando fora do horário da cantina (seg–sáb, 7h–22h)? Rode `SEED_TURNO_DEMO=true npm run db:seed` para criar um
> turno "Demonstração" de 24 h, ou ative um turno em **Turnos** no painel admin.

## Perguntas prováveis

**Por que a confirmação vem do gateway e não do site?** Porque o site roda no aparelho do cliente e pode ser
adulterado. Só o gateway sabe se o dinheiro entrou; ele avisa por um webhook **assinado** que conferimos.

**E se o webhook chegar duas vezes?** É comum (o gateway reenvia se não recebeu resposta). O processamento é
idempotente: `UPDATE pagamento SET status='CONFIRMADO' WHERE status IN ('PENDENTE',…)`; na segunda vez nada muda.

**E se o cliente pagar depois que o pedido foi cancelado?** RN07: o webhook encontra o pedido cancelado e estorna
automaticamente. Se o gateway estiver fora do ar no estorno, o agendador tenta de novo a cada 30 s.

**Como garantem que não entram 21 pedidos numa janela de 20?** Transação com `SELECT … FOR UPDATE` na linha do turno:
pedidos simultâneos do mesmo turno são processados um de cada vez. Há teste com 10 clientes ao mesmo tempo.

**Por que a cozinha não vê o código de retirada?** Se visse, qualquer um poderia dizer "sou o pedido 12" e o
atendente leria o código na tela. O código é a prova de que quem retira é o dono do pedido.

**Qual a diferença entre Adapter e Factory aqui?** A Factory decide **qual** objeto criar (Pix ou cartão). O Adapter
resolve **como conversar** com uma API externa que tem outro formato. Um não substitui o outro.

**Por que WebSocket e não recarregar a cada segundo?** 300 alunos × 1 requisição/s = 300 req/s só para perguntar "mudou?".
Com WebSocket a conexão fica aberta e o servidor só envia quando algo muda.

**O que acontece se a API reiniciar com pedidos aguardando?** Nada se perde: o estado está no PostgreSQL. O agendador
volta a rodar e cancela os que passaram de 10 min.
