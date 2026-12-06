# Semana 2 — Arquitetura, ferramentas e fundação

> Branch: `semana-2` · [Plano das 4 semanas](../ROADMAP.md) · Etapas 3 e 4 do [SDD](../sdd/README.md) · Fases 0, 1 e 2 do [SDD/tasks](../sdd/tasks.md)

## Objetivo

Decidir **como** construir o que a Semana 1 especificou, e provar que a decisão funciona: a arquitetura, os
diagramas, os padrões de projeto, as ferramentas e a base do código rodando de ponta a ponta. Ao fim desta semana,
o cliente **cria a conta, confirma o e-mail, entra, vê o cardápio e monta o carrinho com adicionais**; o
administrador **gerencia produtos, adicionais e preços**; a equipe marca **esgotado**.

## Artefatos de arquitetura

| Artefato | Arquivo |
|---|---|
| Arquitetura e modelagem (documento entregue: UML, MVC, padrões) | [originais/cantina-express-arquitetura-modelagem.pdf](../originais/cantina-express-arquitetura-modelagem.pdf) |
| SDD etapa 3: Planejamento técnico (stack, MVC, API, padrões, SOLID) | [sdd/plan.md](../sdd/plan.md) |
| SDD etapa 4: Tarefas e rastreabilidade | [sdd/tasks.md](../sdd/tasks.md) |
| Decisões de arquitetura (ADRs) | [adr/README.md](../adr/README.md) |

**Resumo:** cliente-servidor; API REST + WebSocket; servidor em MVC; padrões Factory, Singleton, Decorator,
Adapter e Proxy (mais Observer), seguindo SOLID.

## O que mudou entre o documento de arquitetura e a implementação (e por quê)

Ao implementar, algumas decisões foram refinadas. Isso é esperado no SDD: a especificação é viva. Cada mudança está
registrada como ADR em [docs/adr](../adr/README.md).

| O documento dizia | Implementação | Motivo |
|---|---|---|
| Jest | Vitest (mesma API do Jest) | Roda TypeScript/ESM sem configuração extra e é bem mais rápido |
| Tabela `HORARIO_RETIRADA` | Janelas de 10 min **calculadas** a partir do `TURNO`; o pedido guarda `retiradaEm` | Não precisa gerar milhares de linhas; mudar a capacidade vale só para pedidos novos (RF15) naturalmente |
| — | Padrão **Observer** (`EventBus`) | Tempo real, notificações e auditoria reagem a eventos sem o `PedidoService` conhecê-los (OCP) |

## O que foi entregue

| Requisito | Como foi atendido | Onde está no código | Teste |
|---|---|---|---|
| RF01 Cadastro/login institucional | Domínios aceitos em `DOMINIOS_INSTITUCIONAIS`; link de confirmação (JWT de 24 h) por e-mail; login só após confirmar | `services/AuthService.ts`, `controllers/AuthController.ts` | `tests/aceite/rf01-autenticacao.test.ts` |
| RF02 Cardápio do dia | `GET /api/cardapio` agrupado por categoria; esgotado sem botão de compra | `services/CardapioService.ts`, `pages/Cardapio.tsx` | `rf02-rf03-cardapio-carrinho.test.ts` |
| RF03 Carrinho com adicionais | Preço calculado **no servidor** com Decorator (`POST /api/carrinho/cotacao`) | `menu/ItemCardapio.ts`, `services/CalculadoraPreco.ts` | `unit/decorator.test.ts` + aceite |
| RF11 Gestão de produtos | CRUD de produtos e adicionais só para ADMIN | `services/ProdutoService.ts`, `pages/admin/Produtos.tsx` | `rf11-produtos-rnf06.test.ts` |
| RF12 Esgotado (parte 1) | Atendente/admin marcam; cardápio reflete na hora (cache invalidado); carrinho remove o item | `ProdutoService.marcarEsgotado`, `pages/Carrinho.tsx` | aceite RF02 |
| RNF01 Cliente-servidor + MVC | React (cliente) ↔ API REST (servidor) com Controllers / Services / Models / Views | `apps/web`, `apps/api/src` | revisão |
| RNF05 Segurança | bcrypt (custo 10), JWT com expiração (8 h), Helmet, limite de tentativas no login | `AuthService`, `app.ts`, `routes/index.ts` | aceite RF01 |
| RNF06 Autorização | 403 para perfil errado: middleware `autorizar` + `ProdutoServiceProtectionProxy` | `middlewares/autenticacao.ts`, `proxies/` | `unit/proxies.test.ts` + aceite |

**Testes:** 30 testes (unitários + aceite), rodando contra um PostgreSQL de teste real.

## Stack (e por que cada uma)

| Camada | Tecnologia | Por quê |
|---|---|---|
| Linguagem | **TypeScript** (front e back) | Uma linguagem para o grupo todo; `interface` deixa os padrões de projeto explícitos |
| API | **Node.js 22 + Express 5** | Padrão de mercado, simples de explicar; MVC fica visível nas pastas |
| Banco | **PostgreSQL 16** | Relacional, transações ACID para pedido/pagamento |
| ORM | **Prisma 7** | Schema legível (`schema.prisma` = modelo de dados), migrations versionadas, consultas tipadas |
| Validação | **Zod** | Valida a entrada de cada rota e gera mensagens de erro por campo |
| Front-end | **React 19 + Vite + Tailwind CSS 4** | Site responsivo (celular e computador — RNF13) e build rápido |
| Dados no front | **TanStack Query** | Cache, recarregamento e estados de carregamento/erro prontos |
| Testes | **Vitest + Supertest** | Testes unitários e de aceite da API (RNF09) |
| Infra local | **Docker Compose** (PostgreSQL + Mailpit) | Um comando sobe o banco e uma caixa de e-mail para ver os links |

## Arquitetura do código (API)

```
apps/api/src
├── config/Config.ts            Singleton — configuração validada (Zod)
├── database/Database.ts        Singleton — pool de conexões (Prisma)
├── routes/index.ts             mapa de rotas → controllers
├── controllers/                C do MVC: valida entrada, chama service, devolve view
├── services/                   regras de negócio (casos de uso)
├── views/                      V do MVC: formato do JSON de saída (ex.: nunca expor senhaHash)
├── menu/ItemCardapio.ts        Decorator dos adicionais
├── proxies/                    Proxy de cache (cardápio) e de proteção (produtos)
├── events/                     Observer (EventBus) — eventos de domínio
├── middlewares/                autenticação JWT, autorização por perfil, tratamento de erros
├── notifications/Mailer.ts     envio de e-mail (SMTP / console / memória para testes)
└── container.ts                composition root: monta e injeta as dependências (DIP)
prisma/schema.prisma            M do MVC: modelo de dados (+ migrations)
```

Fluxo de uma requisição: `rota → middleware (autentica/autoriza) → Controller → Service → Prisma → PostgreSQL`,
e a resposta volta por uma **View** (JSON). Erros viram JSON padrão `{ erro: { codigo, mensagem } }`.

## Padrões de projeto desta semana

| Padrão | Arquivo | Explique assim |
|---|---|---|
| **Singleton** | `config/Config.ts`, `database/Database.ts` | Construtor privado + `get()`. Uma configuração e **um pool de conexões por processo** — sem isso cada service abriria o seu pool e o banco esgotaria conexões no pico |
| **Decorator** | `menu/ItemCardapio.ts` | `new Adicional(new Adicional(new ItemBase('X-Burger',1500),'Queijo',300),'Ovo',200)` → R$ 20. Combina adicionais em tempo de execução, sem uma classe por combinação |
| **Proxy (cache)** | `proxies/CardapioCacheProxy.ts` | Mesma interface do `CardapioService`; responde do cache por 60 s; é limpo quando algo muda. 300 alunos → 1 consulta |
| **Proxy (proteção)** | `proxies/ProdutoServiceProtectionProxy.ts` | Mesma interface do `ProdutoService`; confere o perfil antes de delegar; o serviço real não tem `if (perfil)` |
| **Observer** | `events/EventBus.ts` | `ProdutoService` publica `cardapio.alterado`; o cache escuta e se limpa. Quem publica não conhece quem escuta |
| **Injeção de dependência** | `container.ts` | Único lugar com `new` das classes concretas; nos testes trocamos o Mailer por um em memória |

**SOLID nesta semana:** S — `CalculadoraPreco` só calcula preço; `AuthService` só autentica. O — novo adicional
não exige classe nova. L — o proxy substitui o serviço real em qualquer lugar. I — `CardapioLeitura` (só
`obter()`) separada de `ProdutoAdmin`. D — controllers dependem de interfaces, não de classes concretas.

## Como rodar

```bash
docker compose up -d          # PostgreSQL + Mailpit
npm install
cp apps/api/.env.example apps/api/.env
npm run db:migrate && npm run db:seed
npm run dev                   # API em :3333 e site em :5173
npm test                      # testes da API
```

Logins de demonstração (senha `cantina123`): `admin@cantina.local`, `cozinha@cantina.local`, `aluno@sempreceub.com`.

## Roteiro da demonstração (5 min)

1. **Cadastro** com `@gmail.com` → recusado. Com `@sempreceub.com` → "enviamos um link". Abrir o Mailpit
   (`localhost:8025`) e clicar no link → conta ativada → login.
2. **Cardápio:** adicionar X-Burger com queijo extra e ovo → no carrinho aparece **R$ 20,00** (cenário de aceite do RF03).
3. **Admin:** entrar como `admin@cantina.local`, mudar o preço de um produto, marcar outro como esgotado →
   voltar ao cardápio: aparece "Esgotado" sem botão de compra (RF02/RF12).
4. **Segurança:** mostrar o teste que chama `POST /api/produtos` como cliente e recebe **403** (RNF06) e o banco
   com `senha_hash` no formato `$2b$10$...` (RNF05).
5. Rodar `npm test` ao vivo.

## Perguntas prováveis

**Onde está o MVC?** Model = `schema.prisma` + services de domínio; View = `views/*` (JSON) e as telas React;
Controller = `controllers/*`. O controller não tem regra de negócio: valida, chama o service e responde.

**Por que o preço é calculado no servidor se o front já mostra o valor?** Porque o cliente pode ser adulterado
(alguém poderia mandar "R$ 0,01"). O front só mostra uma prévia; o valor oficial vem de `/carrinho/cotacao` e,
na Semana 3, é recalculado na criação do pedido.

**Por que bcrypt e não SHA-256?** SHA é rápido demais: dá para testar bilhões de senhas por segundo. O bcrypt
é lento de propósito (custo 10 ≈ 70 ms) e usa *salt*, então duas senhas iguais geram hashes diferentes.

**O que tem dentro do JWT?** `sub` (id do usuário), `perfil`, `nome`, `exp`. Ele é **assinado**, não criptografado:
qualquer um lê, ninguém altera sem a chave. Por isso não colocamos dados sensíveis nele.

**Por que o Singleton aqui não é má prática?** Ele é usado só onde ter duas instâncias seria um erro (dois pools
de conexão, duas configurações divergentes). Os services NÃO são singletons: são criados no `container.ts` e
injetados, o que mantém tudo testável.

**O cache não mostra dado velho?** Não para esgotado/preço: o `ProdutoService` publica `cardapio.alterado` e o
proxy se limpa na hora. Os 60 s só valem quando nada mudou.

**Por que o carrinho fica no navegador?** Montar o carrinho não precisa do servidor e não deve "reservar" nada.
O pedido só é criado no checkout (Semana 3), quando o preço é fixado (RN05).
