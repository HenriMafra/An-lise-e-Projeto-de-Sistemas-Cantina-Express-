# Guia de estudo para a apresentação

> Leia este guia de cima para baixo antes de apresentar. Cada seção responde *"o que é"*, *"por que assim"* e
> *"o que o professor pode perguntar"*. Os detalhes de cada fase estão em [`semanas/`](semanas/) e cada decisão
> está registrada nas [ADRs](adr/README.md).

## 1. O projeto em 30 segundos

> "No intervalo, a fila da cantina come o tempo do aluno. O Cantina Express deixa o aluno **montar o pedido, escolher
> um horário de retirada de 10 minutos e pagar por Pix ou cartão pelo celular**. A cozinha recebe o pedido na hora, em
> uma fila ordenada por horário, e quando marca 'pronto' o aluno é avisado. Na retirada ele só informa um código de 4
> dígitos. O administrador cuida do cardápio, dos turnos, da equipe e vê o relatório de vendas."

Atores: **Cliente** (aluno/professor com e-mail institucional), **Atendente** (cozinha), **Administrador**,
e sistemas externos: **gateway de pagamento** e **e-mail**.

## 2. Como o trabalho foi feito: SDD

**Spec-Driven Development**: a especificação vem antes do código, e o código é verificado contra ela.

| Etapa SDD | Arquivo | Pergunta que responde |
|---|---|---|
| 1. Descoberta | [`sdd/discovery.md`](sdd/discovery.md) | Qual é o problema, para quem? |
| 2. Especificação | [`sdd/specs.md`](sdd/specs.md) | O que o sistema faz? (RF, RN, RNF **com critério de aceite**) |
| 3. Plano técnico | [`sdd/plan.md`](sdd/plan.md) | Como vamos construir? (arquitetura, padrões, modelo de dados) |
| 4. Tarefas | [`sdd/tasks.md`](sdd/tasks.md) | Em que ordem? Cada tarefa aponta o requisito |

**A prova de que seguimos o SDD:** cada critério de aceite virou um teste automatizado com o ID do requisito no nome
(`tests/aceite/rf05-pagamento.test.ts`). Se o código deixa de cumprir a especificação, o teste falha no CI.

## 3. As 4 semanas

O professor definiu 4 semanas, cada uma construindo uma parte do projeto de forma incremental:

| Branch | Semana | Ideia central |
|---|---|---|
| `semana-1` | Análise de requisitos | *O quê* e *por quê*: problema, RF, RNF, RN, critérios de aceite |
| `semana-2` | Arquitetura, ferramentas e fundação | *Como*: arquitetura, UML, padrões, stack, e a base rodando (login e cardápio) |
| `semana-3` | Fluxo principal | O caso de uso "fazer um pedido" de ponta a ponta: horário, pagamento, cozinha |
| `semana-4` | Gestão, qualidade e entrega final | De protótipo a produto, com provas (testes, carga, CI) |

`git checkout semana-2` mostra o projeto exatamente como estava ao fim daquela semana.

## 4. Arquitetura

```
 Navegador (React)  ──HTTPS/REST──►  API Express (MVC)  ──Prisma──►  PostgreSQL
        ▲                              │   │
        └────────WebSocket─────────────┘   ├──► Gateway Pix / Cartão (Adapters)  ──webhook assinado──┐
                                            └──► SMTP (e-mail)                                         │
                                 ◄──────────────────────────────────────────────────────────────────────┘
```

**Cliente-servidor em camadas, com MVC na API:**

- **Model:** `prisma/schema.prisma` (dados) + `domain/` (regras puras, ex.: máquina de estados) + `services/` (casos de uso).
- **View:** `views/PedidoView.ts`, `views/UsuarioView.ts`. Decidem o JSON que sai (a cozinha não vê o código de retirada; ninguém vê `senhaHash`).
- **Controller:** `controllers/`. Valida a entrada (Zod), chama o service e devolve a view.
- **Composition root:** `container.ts` monta todos os objetos e injeta as dependências (sem framework de DI: dá para ler).

**Caminho de uma requisição:**
1. `routes/index.ts`
2. middleware `autenticar` (JWT) → `autorizar(perfil)`
3. controller (Zod)
4. service (regra + transação)
5. Prisma
6. view → JSON
7. Erros viram `AppError` → `tratarErros` → JSON padronizado com status HTTP correto.

## 5. Stack e por que cada uma

| Camada | Escolha | Por quê (resposta curta) |
|---|---|---|
| Linguagem | **TypeScript** de ponta a ponta | Uma linguagem para o grupo todo; interfaces tipadas deixam os padrões explícitos |
| API | **Node 22 + Express 5** | O framework web mais usado em Node; simples de explicar (middleware → controller) |
| Banco | **PostgreSQL 16** | Pedidos e pagamentos precisam de transação, trava de linha e índice parcial |
| ORM | **Prisma 7** | Schema legível, migrations versionadas, consultas tipadas |
| Validação | **Zod** | Valida e tipa a entrada em um lugar só |
| Tempo real | **Socket.IO** | WebSocket com reconexão automática e "salas" (por usuário e cozinha) |
| Front | **React 19 + Vite + Tailwind** | Padrão de mercado; Vite é rápido; Tailwind dá responsividade sem CSS espalhado |
| Dados no front | **TanStack Query** | Cache e "buscar de novo" quando o WebSocket avisa que mudou |
| Testes | **Vitest + Supertest** | API do Jest, mas roda TS/ESM sem configuração |
| Operação | **Docker + GitHub Actions** | Mesmo ambiente em qualquer máquina; teste automático a cada push |

## 6. Padrões de projeto (o professor vai pedir para apontar no código)

| Padrão | Tipo | Onde | Em uma frase |
|---|---|---|---|
| **Singleton** | Criacional | `config/Config.ts`, `database/Database.ts` | Uma única configuração e um único pool de conexões por processo |
| **Factory** | Criacional | `payments/PagamentoFactory.ts`, `notifications/NotificadorFactory.ts` | Decide *qual* objeto criar (Pix/cartão; e-mail/push) sem `if/else` espalhado |
| **Decorator** | Estrutural | `menu/ItemCardapio.ts` | "X-Burger + bacon + ovo": cada adicional embrulha o item e soma preço e descrição |
| **Adapter** | Estrutural | `payments/adapters.ts` | Converte a API de cada gateway (formatos diferentes) para a nossa interface `GatewayPagamento` |
| **Proxy (cache)** | Estrutural | `proxies/CardapioCacheProxy.ts` | Mesma interface do serviço, mas responde do cache; limpo quando algo muda |
| **Proxy (proteção)** | Estrutural | `proxies/ProdutoServiceProtectionProxy.ts` | Mesma interface, mas confere o perfil antes de deixar alterar produto |
| **Observer** | Comportamental | `events/EventBus.ts` | O pedido "anuncia" que mudou; WebSocket, notificação, auditoria e cache reagem sozinhos |
| **State (máquina de estados)** | Comportamental | `domain/StatusPedido.ts` | Tabela de transições permitidas; qualquer outra é recusada |

**Adapter × Factory × Proxy (pergunta clássica):**
- a **Factory** escolhe *qual* objeto criar;
- o **Adapter** traduz *como falar* com algo de formato diferente;
- o **Proxy** fica *na frente* de um objeto com a mesma interface, para controlar o acesso (cache ou permissão).

**SOLID no projeto:**
- **S:** `CalculadoraPreco` só calcula preço.
- **O:** novo meio de pagamento = novo Adapter registrado na Factory.
- **L:** qualquer `GatewayPagamento` serve onde outro serve.
- **I:** o cardápio expõe `CardapioLeitura` (só leitura) separado de `ProdutoAdmin`.
- **D:** services recebem dependências pelo construtor (`container.ts`), por isso os testes trocam o relógio, o e-mail e o gateway.

## 7. O fluxo principal, passo a passo

1. **Cardápio**: `GET /api/cardapio` passa pelo `CardapioCacheProxy` (cache de 60 s, limpo por evento quando preço ou estoque mudam).
2. **Carrinho**: fica no navegador. O preço é sempre recalculado no servidor (`POST /carrinho/cotacao`), porque o cliente pode adulterar o preço.
3. **Horário**: janelas de 10 min calculadas a partir do **turno**. Mínimo de 15 min de antecedência; capacidade por janela (RN01).
4. **Criar pedido**: tudo numa **transação**:
   - `SELECT … FOR UPDATE` no turno, para que dois pedidos não peguem a última vaga;
   - preços copiados para o pedido (RN05);
   - código de 4 dígitos único entre pedidos abertos (índice parcial).
5. **Pagar**: a Factory cria o Adapter (Pix ou cartão), que chama o gateway. Se o gateway não responde em 30 s: 503 e o pedido continua aguardando (RNF11).
6. **Confirmação**: **somente por webhook** assinado com HMAC-SHA256, processado de forma idempotente. Sem pagamento em 10 min, o pedido é cancelado (RN02).
7. **Cozinha**:
   - a fila chega pelo WebSocket;
   - "Em preparo" → "Pronto" → notificação (RF07);
   - código correto → "Retirado".
   - Não retirado até o fim do turno → "Não retirado", sem estorno (RN04).
8. **Cancelamento**: cliente só antes do preparo; a cantina a qualquer momento com motivo. Estorno automático. Pagou depois de cancelado → estorno (RN07).

**Máquina de estados:**
- AGUARDANDO_PAGAMENTO → PAGO → EM_PREPARO → PRONTO → RETIRADO
- Saídas laterais:
  - CANCELADO: de AGUARDANDO, PAGO ou EM_PREPARO
  - NAO_RETIRADO: de PRONTO

## 8. Qualidade: os números para decorar

- **94 testes** (10 arquivos de aceite + 5 unitários), **cobertura de 85,9%** (meta: 70%).
- **Teste de carga:** 300 usuários simultâneos → p97,5 = **445 ms** (meta: 500 ms), **0 erros**; aguenta 1 300 req/s numa instância.
- **Concorrência:** há um teste com 10 clientes ao mesmo tempo disputando 3 vagas, e exatamente 3 conseguem.
- **CI:** cada push roda tipos, testes com cobertura mínima e build.

## 9. Banco de questões (com respostas)

### Requisitos e processo
- **Diferença entre RF, RN e RNF?**
  - RF é *o que* o sistema faz ("cancelar pedido").
  - RN é a *regra do negócio* que limita isso ("só antes do preparo").
  - RNF é *como* deve ser: desempenho, segurança, LGPD…
- **Para que serve o critério de aceite?** Torna o requisito testável. "Rápido" não é testável; "p95 ≤ 500 ms com 300 usuários" é.
- **Como sabem que todo RF foi implementado?** A matriz de rastreabilidade em `sdd/tasks.md` e um teste de aceite por RF.

### Arquitetura
- **Por que MVC e não microsserviços?** Uma equipe pequena e um domínio pequeno. Microsserviços trariam rede, deploy e consistência distribuída sem ganho. O monólito é modular (services separados) e escala horizontalmente porque a API não guarda estado.
- **A API escala?** Sim:
  - o JWT não guarda sessão no servidor;
  - o estado está no PostgreSQL;
  - várias réplicas atrás de um balanceador.
  - O que muda: o EventBus e o Socket.IO passam a usar Redis Pub/Sub (ADR-04), sem mexer nas regras.
- **Por que WebSocket?** RF06 pede atualização em até 5 s. Polling de 300 alunos por segundo seria 300 req/s só perguntando "mudou?".

### Dados
- **Por que centavos?** `0.1 + 0.2 ≠ 0.3` em float. Com inteiros, o relatório fecha ao centavo.
- **Por que copiar nome e preço para o pedido?** RN05: mudar o cardápio não pode alterar pedido já feito nem o relatório.
- **O que impede 21 pedidos numa janela de 20?** O `SELECT … FOR UPDATE` dentro da transação serializa os pedidos do mesmo turno.

### Pagamento e segurança
- **O número do cartão passa pela API?** Não:
  - o navegador manda os dados direto ao gateway (tokenização) e recebe um token;
  - a API só vê o token;
  - no banco fica só a referência (RNF07, PCI-DSS).
- **Como sabem que o webhook é verdadeiro?** Assinatura HMAC-SHA256 com segredo compartilhado, comparada em tempo constante (`timingSafeEqual`). Falsa → 401.
- **Webhook duplicado?** Processamento idempotente: confirmar algo já confirmado não faz nada.
- **Os gateways são reais?** São *sandboxes* que imitam o comportamento real (Pix estilo Bacen, cartão estilo Stripe), com timeout, recusa e webhook. Para produção, troca-se o SDK dentro do Adapter; o resto do sistema não muda. É exatamente para isso que o Adapter existe.
- **Senhas?** bcrypt (custo 10), com salt, lento de propósito. Nunca saem da API (a View remove).
- **Como funciona o JWT?** Token assinado com HMAC, expira em 8 h (RNF05). A cada requisição conferimos se a conta segue ativa (com cache de 30 s invalidado por evento).

### Testes e desempenho
- **Como testam horário se depende da hora atual?** O relógio é injetado (`RelogioFixo` nos testes), e dá para "avançar 11 minutos" para testar a expiração.
- **Unitário × aceite?**
  - Unitário testa uma peça isolada (o Decorator soma certo).
  - Aceite testa o requisito pela API HTTP real, com banco real (o aluno paga e o pedido vai para a cozinha).
- **O teste de carga passou de primeira?** Não. Medimos com o profiler, achamos fuso horário e log síncrono gastando CPU, corrigimos e saímos de 706 para 1 300 req/s. Ver `semanas/semana-4.md`.

### LGPD
- **Quais dados guardam e por quê?**
  - nome e e-mail: login e aviso;
  - histórico de pedidos: RF14 e relatório.
  - Cartão nunca.
- **Excluir conta apaga tudo?** Apaga os dados pessoais (anonimiza). O pedido fica sem identificar a pessoa, porque o relatório financeiro precisa dele (art. 16 da LGPD).

## 10. Como se preparar: o professor pergunta para uma pessoa ao acaso

Não há divisão de partes: **qualquer pessoa pode ser chamada para responder sobre qualquer semana**. Por isso
cada integrante precisa conseguir:

1. Contar o projeto em 30 segundos (seção 1).
2. Dizer o que foi feito em cada semana e por que nessa ordem (seção 3).
3. Seguir o caminho de uma requisição, da tela ao banco e de volta (seção 4).
4. Apontar no código cada padrão de projeto (seção 6).
5. Explicar o fluxo do pedido e a máquina de estados (seção 7).
6. Dar os números de qualidade (seção 8).
7. Responder às perguntas da seção 9 sem ler.

**Plano de estudo sugerido (cada pessoa, sozinha):** leia o relatório visual completo, depois este guia; então
um integrante faz as perguntas da seção 9 em ordem aleatória para outro, trocando de papel.

**Como responder bem:** comece pela ideia em uma frase, dê um exemplo do projeto e, se der, aponte o arquivo.
Ex.: *"Observer é quando um objeto avisa vários outros que algo mudou, sem conhecê-los. No projeto, o
`PedidoService` publica `pedido.status_alterado` no `EventBus`, e o WebSocket, a notificação e a auditoria reagem."*

## 11. Checklist antes de apresentar

```bash
docker compose up -d && npm install && npm run db:migrate && SEED_TURNO_DEMO=true npm run db:seed
npm run dev          # http://localhost:5173
npm run test:cov     # em outra aba
```

- Deixe abertas três janelas: **aluno**, **cozinha** e **admin** (de preferência em perfis diferentes do navegador).
- Abra o Mailpit em http://localhost:8025 para mostrar os e-mails.
- Rode `npm run carga` antes e deixe o resultado na tela (leva cerca de 40 s).
