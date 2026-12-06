# Decisões de arquitetura (ADRs)

ADR = *Architecture Decision Record*: registro curto de **uma decisão**, das alternativas e do motivo.
Serve para responder "por que vocês fizeram assim?" com argumento, não com "porque sim".

| # | Decisão | Alternativa descartada | Motivo | Semana |
|---|---|---|---|---|
| ADR-04 | Cache do cardápio por até 60 s (Proxy), limpo a cada mudança de preço/disponibilidade | Consultar o banco a cada acesso | RNF02/RNF03 no pico do intervalo sem contrariar o RF12 | 2 |
| ADR-05 | TypeScript de ponta a ponta em um monorepo (npm workspaces) | Back-end em Java/Spring e front em JS | Uma linguagem só para o grupo inteiro; interfaces tipadas deixam os padrões explícitos; um único `npm install` | 2 |
| ADR-06 | PostgreSQL + Prisma; dinheiro em **centavos (inteiro)** | MongoDB; preço em `float` | Pedidos e pagamentos são relacionais e precisam de transação; `0.1 + 0.2 ≠ 0.3` em float | 2 |
| ADR-07 | Vitest em vez de Jest | Jest | Mesma API (`describe/it/expect`), mas roda TypeScript/ESM sem configuração e é mais rápido | 2 |
| ADR-08 | JWT sem estado + checagem de conta ativa a cada requisição | Sessão guardada em memória no servidor | Várias instâncias da API atendem qualquer usuário (RNF03); desativar funcionário corta o acesso na hora (RF17) | 2 |
| ADR-09 | Eventos de domínio com Observer (`EventBus`) | Chamar cache/socket/notificação direto do service | O service não conhece quem reage; nova reação = novo ouvinte (OCP) | 2 |
| ADR-10 | Autorização em duas camadas: middleware na rota **e** Proxy de proteção no serviço | Só uma das duas | Defesa em profundidade; o middleware responde 403 antes de validar os dados | 2 |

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
