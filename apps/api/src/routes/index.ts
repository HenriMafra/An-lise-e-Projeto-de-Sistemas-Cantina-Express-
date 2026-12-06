import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import type { Container } from '../container.js';
import { autenticar, autorizar } from '../middlewares/autenticacao.js';
import { AuthController } from '../controllers/AuthController.js';
import { CardapioController } from '../controllers/CardapioController.js';
import { ProdutoController } from '../controllers/ProdutoController.js';

/** Mapa de rotas da API (cada rota aponta o requisito que atende). */
export function criarRotas(c: Container) {
  const r = Router();
  const logado = autenticar(c.auth, c.db);

  const authCtrl = new AuthController(c.auth, c.db, c.config);
  const cardapioCtrl = new CardapioController(c.cardapio, c.calculadora);
  const produtoCtrl = new ProdutoController(c.produtos);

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

  return r;
}
