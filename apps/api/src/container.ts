import { Config } from './config/Config.js';
import { Database } from './database/Database.js';
import { criarEventBus } from './events/eventos.js';
import { criarMailer, type Mailer } from './notifications/Mailer.js';
import { AuthService } from './services/AuthService.js';
import { CardapioService } from './services/CardapioService.js';
import { CardapioCacheProxy } from './proxies/CardapioCacheProxy.js';
import { ProdutoService } from './services/ProdutoService.js';
import { ProdutoServiceProtectionProxy } from './proxies/ProdutoServiceProtectionProxy.js';
import { CalculadoraPreco } from './services/CalculadoraPreco.js';
import { RelogioDoSistema, type Relogio } from './domain/Relogio.js';
import { TurnoService } from './services/TurnoService.js';
import { PedidoService } from './services/PedidoService.js';
import { PagamentoFactory } from './payments/PagamentoFactory.js';
import { CartaoGatewayAdapter, PixGatewayAdapter } from './payments/adapters.js';
import { enviarHttp, PixProviderSDK } from './payments/sandbox/PixProviderSDK.js';
import { CartaoProviderSDK } from './payments/sandbox/CartaoProviderSDK.js';
import { EmailNotificador, PushNotificador, type CanalPush } from './notifications/Notificador.js';
import { NotificadorFactory } from './notifications/NotificadorFactory.js';
import { NotificacaoService } from './services/NotificacaoService.js';
import { AuditoriaService } from './services/AuditoriaService.js';
import { UsuarioService } from './services/UsuarioService.js';
import { RelatorioService } from './services/RelatorioService.js';
import { CacheSessoes } from './middlewares/autenticacao.js';

export interface Substituicoes {
  mailer?: Mailer;
  relogio?: Relogio;
  /** Como os gateways simulados entregam o webhook (nos testes: direto na app, sem rede). */
  entregarWebhook?: typeof enviarHttp;
  push?: CanalPush;
}

/**
 * COMPOSITION ROOT — o único lugar que conhece as classes concretas.
 * Todo o resto recebe as dependências pelo construtor (Injeção de Dependência / DIP).
 * Nos testes, basta passar substitutos (ex.: um Mailer em memória).
 */
export function criarContainer(sub: Substituicoes = {}) {
  const config = Config.get();
  const db = Database.get();
  const eventos = criarEventBus();
  const mailer = sub.mailer ?? criarMailer(config);

  const auth = new AuthService(db, config, mailer);
  const calculadora = new CalculadoraPreco(db);

  // Proxy de cache na frente do serviço real; o cache é limpo a cada mudança no cardápio (Observer).
  const cardapio = new CardapioCacheProxy(new CardapioService(db), config.cacheCardapioSegundos);
  eventos.on('cardapio.alterado', () => cardapio.invalidar());

  // Proxy de proteção na frente do serviço de gestão de produtos.
  const produtos = new ProdutoServiceProtectionProxy(new ProdutoService(db, eventos));

  // Relógio injetável: os testes controlam o "agora".
  const relogio = sub.relogio ?? new RelogioDoSistema();
  const turnos = new TurnoService(db, relogio, config.antecedenciaMinutos);

  // Gateways externos (simulados) e seus Adapters, registrados na Factory.
  const entregar = sub.entregarWebhook ?? enviarHttp;
  const sdkPix = new PixProviderSDK(`${config.apiUrl}/api/pagamentos/webhook/pix`, config.pixWebhookSecret, entregar);
  const sdkCartao = new CartaoProviderSDK(`${config.apiUrl}/api/pagamentos/webhook/cartao`, config.cartaoWebhookSecret, entregar);
  const pagamentos = new PagamentoFactory()
    .registrar('PIX', () => new PixGatewayAdapter(sdkPix, config.pixWebhookSecret, config.gatewayTimeoutMs))
    .registrar('CARTAO', () => new CartaoGatewayAdapter(sdkCartao, config.cartaoWebhookSecret, config.gatewayTimeoutMs));

  const pedidos = new PedidoService(db, eventos, calculadora, turnos, pagamentos, relogio, config.minutosParaPagar);

  // RF12: produto esgotou → cancela cobranças em aberto que o contêm.
  eventos.on('produto.esgotado', async ({ produtoId, esgotado }) => {
    if (!esgotado) return;
    const produto = await db.produto.findUnique({ where: { id: produtoId } });
    if (produto) await pedidos.cancelarAbertosComProduto(produtoId, produto.nome);
  });

  // RF07 — notificações. O canal de push é ligado depois, quando o WebSocket sobe (server.ts).
  const ponte: { push?: CanalPush } = { push: sub.push };
  const notificadores = new NotificadorFactory('EMAIL')
    .registrar(new EmailNotificador(mailer))
    .registrar(new PushNotificador(() => ponte.push));
  const notificacoes = new NotificacaoService(db, notificadores, config.webUrl);
  notificacoes.ouvir(eventos);

  // RNF12 — auditoria (outro ouvinte dos mesmos eventos).
  const auditoria = new AuditoriaService(db);
  auditoria.ouvir(eventos);

  const usuarios = new UsuarioService(db, eventos);
  const sessoes = new CacheSessoes();
  eventos.on('usuario.alterado', (e) => sessoes.invalidar(e.usuarioId));
  const relatorios = new RelatorioService(db);

  return {
    config, db, eventos, mailer, auth, calculadora, cardapio, produtos, relogio, turnos, sdkPix, sdkCartao, pagamentos, pedidos,
    notificacoes, auditoria, usuarios, relatorios, sessoes,
    ligarPush: (p: CanalPush) => (ponte.push = p),
  };
}

export type Container = ReturnType<typeof criarContainer>;
