# Cantina Express — 4. Divisão em tarefas

> Etapa 4 de 4 do SDD · [← Planejamento técnico](plan.md) · [Índice](README.md)

> **Situação: todas as tarefas concluídas** (ver branches `semana-2` a `semana-4` e [ROADMAP](../ROADMAP.md)).

> Cada tarefa aponta os requisitos que atende. A coluna **Responsável** é para o grupo preencher.
> Ordem sugerida: as fases dependem das anteriores, mas as tarefas dentro de uma mesma fase podem ser feitas em paralelo.

## Fase 0 — Preparação

| ID | Tarefa | Requisitos | Depende de | Responsável | Status |
| --- | --- | --- | --- | --- | --- |
| T01 | Criar o repositório Git, o README e a estrutura de pastas (ver `plan.md`, Estrutura de pastas) | RNF01 | — | | ✅ |
| T02 | Configurar TypeScript, ESLint, Jest e scripts de build/teste | RNF09 | T01 | | ✅ |
| T03 | Subir o PostgreSQL (Docker) e configurar o Prisma | — | T01 | | ✅ |
| T04 | Implementar `Config` e `Database` como Singleton | RNF01 | T02, T03 | | ✅ |

## Fase 1 — Usuários e segurança

| ID | Tarefa | Requisitos | Depende de | Responsável | Status |
| --- | --- | --- | --- | --- | --- |
| T05 | Modelo `Usuario` e migração | RF01 | T03 | | ✅ |
| T06 | Cadastro com validação e confirmação do e-mail institucional e hash bcrypt | RF01, RNF05 | T05 | | ✅ |
| T07 | Login com JWT e middleware de autenticação | RF01, RNF05 | T06 | | ✅ |
| T08 | Proxy de proteção por perfil (403 para acesso indevido) | RNF06 | T07 | | ✅ |
| T09 | Testes de aceite de RF01 e RNF06 | RNF09 | T06–T08 | | ✅ |
| T41 | Contas de funcionários: criar e desativar (admin) | RF17 | T08 | | ✅ |

## Fase 2 — Cardápio

| ID | Tarefa | Requisitos | Depende de | Responsável | Status |
| --- | --- | --- | --- | --- | --- |
| T10 | Modelos `Produto` e `Adicional`, migração e dados de exemplo | RF02, RF11 | T03 | | ✅ |
| T11 | CRUD de produtos/adicionais (admin) protegido pelo Proxy | RF11 | T08, T10 | | ✅ |
| T12 | `GET /api/cardapio` com `CardapioCacheProxy` (60 s) | RF02, RNF02 | T10 | | ✅ |
| T13 | Marcar produto como esgotado | RF12 | T11 | | ✅ |
| T14 | `ItemCardapio` + Decorators de adicionais + `CalculadoraPreco` | RF03 | T10 | | ✅ |
| T15 | Testes unitários dos Decorators e de aceite de RF02/RF11 | RNF09 | T11–T14 | | ✅ |

## Fase 3 — Pedidos e pagamento

| ID | Tarefa | Requisitos | Depende de | Responsável | Status |
| --- | --- | --- | --- | --- | --- |
| T16 | Modelos `Pedido`, `ItemPedido` e `Pagamento`, com a máquina de estados do pedido | RF06 | T10 | | ✅ |
| T17 | Turnos e horários de retirada configuráveis, com capacidade (padrão 20) e antecedência mínima | RF04, RF15, RN01, RN06 | T16 | | ✅ |
| T18 | Criar pedido a partir do carrinho (preço calculado no servidor) | RF03, RN05 | T14, T16 | | ✅ |
| T19 | Interface `Pagamento` + `PixGatewayAdapter` + `CartaoGatewayAdapter` (sandbox simulado) | RF05 | T16 | | ✅ |
| T20 | `PagamentoFactory` | RF05, RNF08 | T19 | | ✅ |
| T21 | Webhook de confirmação + tratamento de falha/timeout do gateway | RF05, RNF11 | T20 | | ✅ |
| T22 | Cancelamento com estorno, job de cancelamento automático (10 min) e estorno de pagamento atrasado | RF08, RN02, RN03, RN07 | T21 | | ✅ |
| T42 | Cancelamento pela cantina com motivo, aviso e estorno; cancelar cobranças com item esgotado | RF16, RF12 | T13, T22, T26 | | ✅ |
| T23 | Testes de aceite de RF03, RF04, RF05, RF08 e da falha do gateway | RNF09, RNF11 | T17–T22 | | ✅ |

## Fase 4 — Cozinha e notificações

| ID | Tarefa | Requisitos | Depende de | Responsável | Status |
| --- | --- | --- | --- | --- | --- |
| T24 | Fila da cozinha ordenada por horário de retirada | RF09 | T21 | | ✅ |
| T25 | Mudança de status + WebSocket para a cozinha e o cliente | RF06, RF09 | T24 | | ✅ |
| T26 | Interface `Notificador` + `EmailNotificador` + `PushNotificador` + `NotificadorFactory` | RF07, RNF08 | T05 | | ✅ |
| T27 | Enviar notificação ao marcar "Pronto" | RF07 | T25, T26 | | ✅ |
| T28 | Confirmar retirada pelo código de 4 dígitos; marcar "Não retirado" no fim do turno | RF10, RN04 | T25 | | ✅ |
| T29 | Log de auditoria de status e preços | RNF12 | T11, T25 | | ✅ |

## Fase 5 — Cliente web (front-end)

| ID | Tarefa | Requisitos | Depende de | Responsável | Status |
| --- | --- | --- | --- | --- | --- |
| T30 | Telas de login e cadastro | RF01 | T07 | | ✅ |
| T31 | Tela do cardápio + carrinho com adicionais | RF02, RF03, RNF10 | T12, T14 | | ✅ |
| T32 | Checkout: horário de retirada + pagamento | RF04, RF05 | T17, T21 | | ✅ |
| T33 | Acompanhamento do pedido em tempo real + histórico/repetir | RF06, RF14 | T25 | | ✅ |
| T34 | Tela da cozinha (fila, status, retirada) | RF09, RF10 | T25, T28 | | ✅ |
| T35 | Painel admin: produtos e esgotados | RF11, RF12 | T11, T13 | | ✅ |

## Fase 6 — Relatórios, qualidade e entrega

| ID | Tarefa | Requisitos | Depende de | Responsável | Status |
| --- | --- | --- | --- | --- | --- |
| T36 | Relatório de vendas com exportação em PDF e CSV | RF13 | T21 | | ✅ |
| T37 | Exclusão de conta (LGPD) | RNF07 | T07 | | ✅ |
| T38 | Teste de carga com 300 usuários simultâneos | RNF02, RNF03 | T12, T21 | | ✅ |
| T39 | Relatório de cobertura (meta de 70%) e correções | RNF09 | Todas | | ✅ |
| T40 | Diagrama de classes final + apresentação dos padrões | — | Todas | | ✅ |

## Rastreabilidade (requisito → tarefas)

| Requisito | Tarefas |
| --- | --- |
| RF01 | T05, T06, T07, T09, T30 |
| RF02 | T10, T12, T15, T31 |
| RF03 | T14, T18, T31 |
| RF04 | T17, T32 |
| RF15 | T17 |
| RF16 | T42 |
| RF17 | T41 |
| RF05 | T19, T20, T21, T23, T32 |
| RF06 | T16, T25, T33 |
| RF07 | T26, T27 |
| RF08 | T22 |
| RF09 | T24, T25, T34 |
| RF10 | T28, T34 |
| RF11 | T10, T11, T35 |
| RF12 | T13, T35, T42 |
| RF13 | T36 |
| RF14 | T33 |
| RNF02 / RNF03 | T12, T38 |
| RNF05 / RNF06 | T06, T07, T08 |
| RNF07 | T37 |
| RNF08 | T20, T26 |
| RNF09 | T02, T09, T15, T23, T39 |
| RNF11 | T21, T23 |
| RNF12 | T29 |

---

[← Planejamento técnico](plan.md) · [Índice](README.md)
