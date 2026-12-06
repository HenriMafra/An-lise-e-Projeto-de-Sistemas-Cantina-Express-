# Semana 4 — Notificações, gestão e qualidade

> Branch: `semana-4` · Estado: **projeto completo** (todos os RFs, RNs e RNFs da especificação)

## Objetivo

Transformar o fluxo principal (Semana 3) em um **produto que a cantina consegue operar**: o aluno é avisado quando
o pedido fica pronto, o administrador gerencia equipe e vendas, o sistema respeita a LGPD, deixa rastro de tudo
(auditoria) e há **provas** de qualidade: testes de aceite por requisito, cobertura, teste de carga, Docker e CI.

## O que foi entregue

| Requisito | O que faz | Onde está no código | Teste que prova |
|---|---|---|---|
| **RF07** Notificação | Ao marcar "Pronto", avisa pelo canal escolhido (e-mail ou push). Push indisponível → e-mail | `services/NotificacaoService.ts`, `notifications/NotificadorFactory.ts`, `notifications/Notificador.ts`, `realtime/TempoReal.ts`; tela `pages/Conta.tsx`, `components/Notificacoes.tsx` | `aceite/rf07-notificacoes.test.ts` |
| **RN04** Não retirado | Pedido "Pronto" não retirado até o fim do turno vira "Não retirado", **sem estorno**; o aviso aparece antes de pagar | `PedidoService.marcarNaoRetirados`, `jobs/Agendador.ts`, `domain/JanelasRetirada.fimDoTurno` | `aceite/rf07-notificacoes.test.ts` |
| **RF13** Relatório de vendas | Por dia, por produto e por forma de pagamento; exporta **CSV** (abre no Excel) e **PDF** | `services/RelatorioService.ts`, `controllers/GestaoController.ts`; tela `admin/Relatorios.tsx` | `aceite/rf13-rf14-rf17-gestao.test.ts` |
| **RF14** Histórico e repetir | "Repetir" monta o carrinho só com itens/adicionais ainda disponíveis, **aos preços de hoje**, e avisa o que saiu | `PedidoService.repetir`; telas `MeusPedidos.tsx`, `Carrinho.tsx` | `aceite/rf13-rf14-rf17-gestao.test.ts` |
| **RF17** Funcionários | Admin cria e desativa atendentes/admins (sem e-mail institucional). Desativado perde o acesso **na hora** | `services/UsuarioService.ts`, `middlewares/autenticacao.ts`; tela `admin/Funcionarios.tsx` | `aceite/rf13-rf14-rf17-gestao.test.ts` |
| **RNF07** LGPD | Baixar meus dados (JSON) e excluir conta: dados pessoais apagados, pedidos ficam **anonimizados** para o relatório | `UsuarioService.exportarDados/excluirConta`; tela `Conta.tsx` | `aceite/rnf07-rnf12-lgpd-auditoria.test.ts` |
| **RNF12** Auditoria | Toda mudança de status e de preço (e de funcionários) vai para `log_auditoria`, com usuário ou "sistema" | `services/AuditoriaService.ts` (ouvinte do `EventBus`); tela `admin/Auditoria.tsx` | `aceite/rnf07-rnf12-lgpd-auditoria.test.ts` |
| **RNF02/RNF03** Desempenho e escala | 300 usuários simultâneos, p97,5 = 445 ms, zero erro | `scripts/teste-carga.mjs` | `npm run carga` (resultado abaixo) |
| **RNF04** Disponibilidade | Imagem Docker, `/api/saude` para monitor de uptime, desligamento gracioso, tarefas idempotentes | `Dockerfile`, `server.ts`, `routes/index.ts` | `docker compose --profile app up` |
| **RNF09** Testabilidade | Cada RF tem teste de aceite com o ID no nome do arquivo; cobertura ≥ 70% exigida no CI | `apps/api/tests/`, `vitest.config.ts`, `.github/workflows/ci.yml` | `npm run test:cov` |
| **RNF13** Portabilidade | Site responsivo (Tailwind), sem plugin; Notification API com checagem de suporte | `apps/web` | Teste manual em Chrome/Firefox/Safari e celular |

## Como a notificação funciona (explique com este desenho)

```mermaid
sequenceDiagram
    participant Coz as Cozinha (site)
    participant API as PedidoService
    participant Bus as EventBus (Observer)
    participant Not as NotificacaoService
    participant Fab as NotificadorFactory
    participant Cli as Navegador do aluno
    Coz->>API: PATCH /cozinha/pedidos/:id/status {PRONTO}
    API->>API: transição validada (máquina de estados) e gravada
    API->>Bus: emit pedido.status_alterado
    Bus->>Not: ouvinte
    Not->>Fab: criarPara(canal preferido do aluno)
    alt PUSH e aluno conectado
        Fab-->>Not: PushNotificador
        Not->>Cli: Socket.IO "notificacao" → aviso na tela + notificação do sistema
    else e-mail (ou push sem conexão)
        Fab-->>Not: EmailNotificador
        Not->>Not: envia e-mail (SMTP / Mailpit)
    end
```

- **Observer:** o `PedidoService` não sabe que existe notificação; ele só publica o evento. A auditoria, o cache e o
  WebSocket ouvem o mesmo evento.
- **Factory:** escolhe o notificador. Um canal novo (WhatsApp, por exemplo) é uma classe nova registrada na factory, sem mexer no `PedidoService` (OCP).
- **Fallback:** "push" aqui é a notificação no navegador via WebSocket, que só funciona com o site aberto. Se o
  aluno não está conectado, a factory devolve o e-mail. Esse é exatamente o critério de aceite do RF07.

## Teste de carga (RNF02 / RNF03)

`npm run carga` sobe 300 conexões simultâneas contra as rotas que o aluno mais usa no intervalo (cardápio, horários e
"meus pedidos", todas autenticadas):

| Cenário | Req/s | p50 | p90 | **p97,5** | p99 | Erros |
|---|---|---|---|---|---|---|
| Pico: 300 usuários × 1 req/s | 307 | 144 ms | 353 ms | **445 ms** | 479 ms | 0 |
| Estresse: sem pausa (limite de 1 instância) | 1 300 | 197 ms | 463 ms | 610 ms | 748 ms | 0 |

O autocannon não informa p95, então usamos o **p97,5**, que é mais rigoroso: se 97,5% respondem em até 500 ms, 95% também respondem.

### A história da otimização (boa para contar na apresentação)

Na primeira execução **reprovou**: p97,5 = 621 ms. O que fizemos, **medindo antes de mudar**:

1. Aumentar o pool de conexões do banco **não adiantou**. Logo, o gargalo não era o banco.
2. O processo da API estava em 100% de um núcleo de CPU. Rodamos o **profiler** do Node (`--cpu-prof`) e vimos
   - 13% do tempo em conversão de fuso horário (`Intl`), feita para cada janela de 10 minutos;
   - 9% em log síncrono.
3. Correções:
   - calcular a meia-noite local **uma vez** e somar minutos;
   - log assíncrono no `pino`;
   - cache de 30 s da sessão (conta ativa) e dos turnos, invalidado por evento.
4. Resultado: a vazão máxima foi de 706 para **1 300 req/s**, e o pico passou com folga.

> Lição: otimizar sem medir teria nos levado a mexer no banco, que não era o problema.

## Qualidade e entrega contínua

- **Testes:** 15 arquivos, **94 testes**: 10 arquivos de aceite (um por grupo de RF) e 5 unitários.
- **Cobertura:** **85,9%** das instruções e **90%** das linhas. O CI falha se ficar abaixo de 70% (RNF09).
- **CI (GitHub Actions):** a cada push, sobe um PostgreSQL, roda tipos (`tsc`), testes com cobertura e build.
- **Docker:** um único container serve a API e o site já compilado (`WEB_DIST`). As migrations rodam no start
  (`prisma migrate deploy`).
  - `docker compose --profile app up --build` → http://localhost:8080
  - e-mails em http://localhost:8025 (Mailpit)

## Padrões de projeto desta semana

| Padrão | Classe | Para quê |
|---|---|---|
| Factory | `NotificadorFactory` | Escolher e-mail ou push sem `if/else` espalhado (com fallback) |
| Observer | `EventBus` → `NotificacaoService`, `AuditoriaService`, `CacheSessoes` | Notificar, auditar e invalidar cache sem acoplar ao `PedidoService` |
| Strategy (via interface) | `Notificador`, `Mailer` (`SmtpMailer`, `ConsoleMailer`, `MemoriaMailer`) | Trocar implementação por ambiente: SMTP real, console no dev, memória nos testes |
| View (MVC) | `UsuarioView`, `PedidoView` | A exportação LGPD e as telas nunca mostram `senhaHash` |

## Roteiro da demonstração (7 min)

1. **Aluno → 👤 Minha conta:** escolhe "Notificação no navegador" (o navegador pede permissão).
2. **Faz um pedido e paga** (fluxo da Semana 3).
3. **Cozinha** marca "Pronto". Na tela do aluno aparece **"🔔 Pedido #N pronto!"**, sem recarregar a página (RF07).
4. **Troque para e-mail** e repita. O e-mail chega no Mailpit (http://localhost:8025).
5. **Meus pedidos → Repetir:** o carrinho já vem montado. Antes, marque um produto como esgotado na cozinha para mostrar o aviso (RF14).
6. **Admin → Relatórios:** totais, por produto e por dia. Clique em "Exportar PDF" e "Exportar CSV" (RF13).
7. **Admin → Auditoria:** mostra quem mudou cada status (inclusive "sistema" quando o webhook confirmou) (RNF12).
8. **Admin → Funcionários:** desativa o atendente e mostra que ele perde o acesso na próxima ação (RF17).
9. **Aluno → Baixar meus dados / Excluir conta** (RNF07). Depois mostre no relatório que a venda continua contando.
10. **Terminal:** `npm run test:cov` (94 testes, cobertura) e o resultado do `npm run carga`.

## Perguntas prováveis

**Por que o push não usa Firebase/Web Push?**
Web Push com service worker exige HTTPS e chaves VAPID, e o Firebase prende o projeto a um fornecedor.
Para o escopo, o WebSocket já aberto (RF06) entrega a notificação com o site aberto. Com o site fechado, o
fallback por e-mail cumpre o RF07. A evolução é trocar só o `CanalPush` por Web Push: a interface não muda.

**Se o aluno excluir a conta, a venda some do relatório?**
Não. O RF13 exige que o total bata com os pagamentos. O que fazemos:
- o nome vira "Usuário removido" e o e-mail vira um endereço inválido (`removido-<id>@anonimizado.invalid`);
- a senha é invalidada;
- o pedido continua, sem ligação com uma pessoa identificável. Isso é **anonimização**, prevista no art. 16 da LGPD.

**E se ele tiver pedido em aberto?**
A exclusão é bloqueada (422) até o pedido terminar. Senão, perderíamos o contato para estorno ou retirada.

**Por que a auditoria é um ouvinte e não uma linha em cada service?**
Para não esquecer nenhum caso e não poluir a regra de negócio. Tudo que muda status já publica um evento,
e a auditoria só ouve. Novos eventos auditáveis são uma linha em `AuditoriaService.ouvir`.

**Como o relatório decide o que é venda?**
Pela data de **confirmação do pagamento** (não pela data do pedido). Só entram pagamentos `CONFIRMADO`; os estornados ficam fora.
É o critério de aceite: "o total bate com a soma dos pagamentos não estornados".

**Por que CSV com ponto e vírgula?**
O Excel em português usa a vírgula como separador decimal. Com `;` e BOM UTF-8, o arquivo abre com acentos e colunas certas.

**O cache de sessão não quebra o "desativado perde acesso na hora"?**
O cache é invalidado pelo evento `usuario.alterado` no mesmo instante. Com várias instâncias, o evento passaria pelo Redis Pub/Sub (ADR-04),
e o pior caso é o TTL de 30 s.

**99% de disponibilidade (RNF04) foi testado?**
Disponibilidade se mede em produção, com monitoramento. Preparamos o sistema para isso:
- `/api/saude` para um monitor de uptime (UptimeRobot, Better Stack);
- container sem estado → várias réplicas atrás de um balanceador;
- desligamento gracioso;
- tarefas idempotentes;
- estado todo no PostgreSQL gerenciado.

99% em 15 h × 6 dias permite cerca de 3,9 h fora do ar por mês.
