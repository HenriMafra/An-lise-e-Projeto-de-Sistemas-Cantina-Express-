# Decisões de arquitetura (ADRs)

ADR = *Architecture Decision Record*: registro curto de **uma decisão**, das alternativas e do motivo.
Serve para responder "por que vocês fizeram assim?" com argumento, não com "porque sim".

| # | Decisão | Alternativa descartada | Motivo | Semana |
|---|---|---|---|---|
| ADR-01 | API REST + WebSocket (Socket.IO) | Só polling HTTP | RF06 pede atualização em até 5 s; polling de 300 clientes a cada segundo sobrecarrega o servidor | 3 |
| ADR-02 | Pagamento confirmado **só por webhook** assinado (HMAC) | O navegador avisar que pagou | Só o gateway sabe se o dinheiro entrou; o navegador pode ser adulterado (RF05, RNF11) | 3 |
| ADR-03 | Guardar só a referência/token do gateway | Guardar o número do cartão | LGPD e PCI-DSS (RNF07): o número do cartão vai do navegador direto para o gateway | 3 |
| ADR-04 | Cache do cardápio por até 60 s (Proxy), limpo a cada mudança de preço/disponibilidade | Consultar o banco a cada acesso | RNF02/RNF03 no pico do intervalo sem contrariar o RF12 | 2 |
| ADR-05 | TypeScript de ponta a ponta em um monorepo (npm workspaces) | Back-end em Java/Spring e front em JS | Uma linguagem só para o grupo inteiro; interfaces tipadas deixam os padrões explícitos; um único `npm install` | 2 |
| ADR-06 | PostgreSQL + Prisma; dinheiro em **centavos (inteiro)** | MongoDB; preço em `float` | Pedidos e pagamentos são relacionais e precisam de transação; `0.1 + 0.2 ≠ 0.3` em float | 2 |
| ADR-07 | Vitest em vez de Jest | Jest | Mesma API (`describe/it/expect`), mas roda TypeScript/ESM sem configuração e é mais rápido | 2 |
| ADR-08 | JWT sem estado + checagem de conta ativa a cada requisição | Sessão guardada em memória no servidor | Várias instâncias da API atendem qualquer usuário (RNF03); desativar funcionário corta o acesso na hora (RF17) | 2 |
| ADR-09 | Eventos de domínio com Observer (`EventBus`) | Chamar cache/socket/notificação direto do service | O service não conhece quem reage; nova reação = novo ouvinte (OCP) | 2 |
| ADR-10 | Autorização em duas camadas: middleware na rota **e** Proxy de proteção no serviço | Só uma das duas | Defesa em profundidade; o middleware responde 403 antes de validar os dados | 2 |
| ADR-11 | Janelas de retirada **calculadas** a partir do turno; pedido guarda `retiradaEm` | Tabela `HORARIO_RETIRADA` com uma linha por janela | Sem job para gerar linhas todo dia; alterar a capacidade vale só para pedidos novos (RF15) | 3 |
| ADR-12 | Capacidade garantida com `SELECT … FOR UPDATE` na linha do turno | Só contar antes de inserir | Sem trava, 2 clientes simultâneos veem "1 vaga" e os dois entram (condição de corrida) | 3 |
| ADR-13 | Mudança de status com **controle otimista** (`UPDATE … WHERE status = <lido>`) | Ler e gravar sem condição | Se a cozinha e o cliente agem ao mesmo tempo, só um vence e o outro recebe 409 | 3 |
| ADR-14 | Código de retirada único só entre pedidos abertos: **índice único parcial** no PostgreSQL | Validar só no código | O banco garante a regra mesmo com requisições simultâneas (RF10) | 3 |
| ADR-15 | Tarefas automáticas (RN02, estornos pendentes) em um agendador dentro da API, idempotentes | Fila externa (Redis/BullMQ) | Suficiente para a escala; idempotência permite várias instâncias. Evolução: BullMQ | 3 |
| ADR-16 | Relógio injetável (`Relogio`) | Usar `new Date()` direto | Regras de horário testáveis em qualquer dia/hora (DIP) | 3 |
| ADR-17 | Notificação push pelo WebSocket já aberto, com **fallback para e-mail** escolhido pela `NotificadorFactory` | Web Push (service worker + VAPID) ou Firebase | Reaproveita a conexão do RF06, não depende de fornecedor; o critério do RF07 ("sem push, vai por e-mail") vira regra da factory | 4 |
| ADR-18 | Exclusão de conta = **anonimização** dos dados pessoais, mantendo os pedidos | Apagar o usuário e os pedidos | RF13 precisa que o total bata com os pagamentos; LGPD (art. 16) permite manter dado anonimizado | 4 |
| ADR-19 | Cache de 30 s da sessão (conta ativa) e dos turnos, invalidado por evento | Consultar o banco a cada requisição | Medido com profiler no teste de carga; invalidação por evento mantém o RF17 ("desativado perde acesso na hora") | 4 |
| ADR-20 | Log estruturado (pino) com escrita **assíncrona** | Log síncrono / `console.log` | 9% da CPU no teste de carga era escrita de log; JSON estruturado é o que ferramentas de log esperam | 4 |
| ADR-21 | Um único container (API serve o site compilado) + CI no GitHub Actions | Front em CDN separado; deploy manual | Um só deploy, sem CORS em produção; CI impede merge com teste quebrado ou cobertura < 70% (RNF09). Evolução: site em CDN | 4 |

## Detalhes

### ADR-06 — Por que centavos?
Em JavaScript `0.1 + 0.2 === 0.30000000000000004`. Somar adicionais e totais em `float` gera centavos fantasmas
no relatório (RF13 exige que o total bata com os pagamentos). Guardando `1500` em vez de `15.00`, toda conta é
inteira e exata; só a tela converte para "R$ 15,00".

### ADR-08 — JWT e "conta desativada"
O JWT é assinado pelo servidor (HMAC-SHA256) e expira em 8 h (RNF05). Por ser *stateless*, sozinho ele continuaria
válido depois que o admin desativa um funcionário. Por isso o middleware `autenticar` faz uma consulta por chave
primária (custa ~1 ms) para confirmar `ativo = true`.

### ADR-04 — Cache e escala horizontal
O `CardapioCacheProxy` guarda o cardápio em memória do processo. Com várias instâncias da API, cada uma tem o
seu cache e o evento de invalidação precisa chegar a todas: em produção, trocar o `EventBus` em memória por
Redis Pub/Sub (mesma interface `on/emit`) — nenhuma regra de negócio muda.

### ADR-02 — Por que webhook?
Fluxo: a API cria a cobrança no gateway → o cliente paga no banco → **o gateway chama** `POST /api/pagamentos/webhook/pix`
com o corpo assinado (HMAC-SHA256 com um segredo que só nós e o gateway conhecemos). O adapter confere a assinatura;
se for falsa, responde 401. Webhooks podem chegar repetidos: o processamento é **idempotente** (um pagamento
`CONFIRMADO` não é confirmado de novo).

### ADR-12 — Condição de corrida na capacidade
Sem trava: cliente A e B leem "19 pedidos" ao mesmo tempo, os dois inserem → 21 pedidos numa janela de 20.
Com `SELECT id FROM turno WHERE id = $1 FOR UPDATE` dentro da transação, o segundo espera o primeiro terminar e
então lê "20" → recebe 409 "Esse horário acabou de lotar". Há um teste com 10 clientes simultâneos provando isso.

### ADR-17 — Por que "push" pelo WebSocket?
O aluno já mantém uma conexão Socket.IO aberta para acompanhar o pedido (RF06). Quando o pedido fica pronto, a API envia
o evento `notificacao` para a sala `usuario:<id>`. O site mostra um aviso na tela e, se o usuário permitiu, uma notificação do
sistema operacional (Notification API). Se não houver conexão aberta, `PushNotificador.disponivelPara()` é falso e a
`NotificadorFactory` devolve o `EmailNotificador`. Trocar por Web Push no futuro é trocar só o `CanalPush`.

### ADR-19 — Cache com invalidação por evento
Cache com só TTL obriga a escolher entre "rápido" e "correto". Aqui os dois: o TTL é a rede de segurança e o
evento (`usuario.alterado`, mudança de turno) limpa a entrada no mesmo instante. Nos testes, cada teste limpa os
caches junto com o banco para não herdar dados de outro teste.
