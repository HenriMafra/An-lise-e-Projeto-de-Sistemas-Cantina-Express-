import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import type { Container } from '../container.js';
import { autenticar, autorizar } from '../middlewares/autenticacao.js';
import { AuthController } from '../controllers/AuthController.js';
import { CardapioController } from '../controllers/CardapioController.js';
import { ProdutoController } from '../controllers/ProdutoController.js';
import { CozinhaController, PedidoController } from '../controllers/PedidoController.js';
import { SandboxController, WebhookController } from '../controllers/PagamentoController.js';
import { TurnoController } from '../controllers/TurnoController.js';
import { AuditoriaController, ContaController, FuncionarioController, RelatorioController } from '../controllers/GestaoController.js';

/** Mapa de rotas da API (cada rota aponta o requisito que atende). */
export function criarRotas(c: Container) {
  const r = Router();
  const logado = autenticar(c.auth, c.db, c.sessoes);

  const authCtrl = new AuthController(c.auth, c.db, c.config);
  const cardapioCtrl = new CardapioController(c.cardapio, c.calculadora);
  const produtoCtrl = new ProdutoController(c.produtos);
  const pedidoCtrl = new PedidoController(c.pedidos, c.turnos);
  const cozinhaCtrl = new CozinhaController(c.pedidos);
  const webhookCtrl = new WebhookController(c.pagamentos, c.pedidos);
  const turnoCtrl = new TurnoController(c.turnos);
  const cliente = autorizar('CLIENTE');

  // Limita tentativas de login/cadastro (força bruta). Desligado nos testes.
  const limiteAuth = rateLimit({ windowMs: 15 * 60_000, limit: c.config.ambiente === 'test' ? 10_000 : 50, standardHeaders: true, legacyHeaders: false });

  r.get('/saude', async (_req, res) => {
    await c.db.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', horario: new Date().toISOString() });
  });

  // RF01 — autenticação
  r.post('/auth/cadastro', limiteAuth, authCtrl.cadastrar);
  r.get('/auth/confirmar-email', authCtrl.confirmarEmail);
  r.post('/auth/login', limiteAuth, authCtrl.login);
  r.get('/auth/eu', logado, authCtrl.eu);

  // RF02, RF03 — cardápio público e cotação do carrinho
  r.get('/cardapio', cardapioCtrl.obter);
  r.post('/carrinho/cotacao', cardapioCtrl.cotar);

  // RF11, RF12 — gestão do cardápio.
  // Defesa em profundidade: o middleware barra na borda HTTP (403 antes de validar os dados)
  // e o ProdutoServiceProtectionProxy barra de novo na camada de serviço.
  const admin = autorizar('ADMIN');
  const equipe = autorizar('ADMIN', 'ATENDENTE');
  r.get('/produtos', logado, equipe, produtoCtrl.listar);
  r.post('/produtos', logado, admin, produtoCtrl.criar);
  r.put('/produtos/:id', logado, admin, produtoCtrl.atualizar);
  r.delete('/produtos/:id', logado, admin, produtoCtrl.desativar);
  r.patch('/produtos/:id/esgotado', logado, equipe, produtoCtrl.marcarEsgotado);
  r.get('/adicionais', logado, equipe, produtoCtrl.listarAdicionais);
  r.post('/adicionais', logado, admin, produtoCtrl.criarAdicional);
  r.put('/adicionais/:id', logado, admin, produtoCtrl.atualizarAdicional);


  // RF04, RF05, RF06, RF08 — pedidos do cliente
  r.get('/horarios-disponiveis', pedidoCtrl.horarios);
  r.post('/pedidos', logado, cliente, pedidoCtrl.criar);
  r.get('/pedidos/meus', logado, cliente, pedidoCtrl.meus);
  r.get('/pedidos/:id', logado, pedidoCtrl.detalhar);
  r.post('/pedidos/:id/pagamento', logado, cliente, pedidoCtrl.pagar);
  r.post('/pedidos/:id/cancelamento', logado, cliente, pedidoCtrl.cancelar);
  r.get('/pedidos/:id/repetir', logado, cliente, pedidoCtrl.repetir); // RF14

  // RF05 — confirmação de pagamento: só o gateway chama (assinatura HMAC, sem login)
  r.post('/pagamentos/webhook/:metodo', webhookCtrl.receber);

  // RF09, RF10, RF16 — cozinha
  r.get('/cozinha/fila', logado, equipe, cozinhaCtrl.fila);
  r.patch('/cozinha/pedidos/:id/status', logado, equipe, cozinhaCtrl.mudarStatus);
  r.post('/cozinha/pedidos/:id/retirada', logado, equipe, cozinhaCtrl.retirada);
  r.post('/cozinha/pedidos/:id/cancelamento', logado, equipe, cozinhaCtrl.cancelar);

  // RF15 — turnos
  r.get('/turnos', logado, admin, turnoCtrl.listar);
  r.post('/turnos', logado, admin, turnoCtrl.criar);
  r.put('/turnos/:id', logado, admin, turnoCtrl.atualizar);

  // RF07 / RNF07 — conta do usuário (preferências e LGPD)
  const contaCtrl = new ContaController(c.usuarios);
  r.patch('/conta/preferencias', logado, contaCtrl.preferencias);
  r.get('/conta/dados', logado, contaCtrl.exportar);
  r.delete('/conta', logado, cliente, contaCtrl.excluir);

  // RF17 — funcionários
  const funcCtrl = new FuncionarioController(c.usuarios);
  r.get('/funcionarios', logado, admin, funcCtrl.listar);
  r.post('/funcionarios', logado, admin, funcCtrl.criar);
  r.patch('/funcionarios/:id', logado, admin, funcCtrl.atualizar);

  // RF13 — relatórios; RNF12 — auditoria
  r.get('/relatorios/vendas', logado, admin, new RelatorioController(c.relatorios).vendas);
  r.get('/auditoria', logado, admin, new AuditoriaController(c.auditoria).listar);

  // Simulação dos sistemas externos de pagamento (apenas em modo sandbox)
  if (c.config.sandboxPagamentos) {
    const sandbox = new SandboxController(c.sdkPix, c.sdkCartao);
    r.post('/sandbox/pix/:txid/pagar', sandbox.pagarPix);
    r.post('/sandbox/cartao/tokens', sandbox.tokenizarCartao);
    r.post('/sandbox/falhas', logado, admin, sandbox.falhas);
  }

  return r;
}
