import type { Request, Response } from 'express';
import { z } from 'zod';
import type { PagamentoFactory } from '../payments/PagamentoFactory.js';
import type { PedidoService } from '../services/PedidoService.js';
import type { PixProviderSDK } from '../payments/sandbox/PixProviderSDK.js';
import type { CartaoProviderSDK } from '../payments/sandbox/CartaoProviderSDK.js';
import { ErroValidacao } from '../shared/erros.js';

/**
 * POST /api/pagamentos/webhook/:metodo — chamado PELO GATEWAY (não pelo cliente).
 * O adapter confere a assinatura HMAC e traduz o formato do gateway (ADR-02).
 */
export class WebhookController {
  constructor(
    private readonly factory: PagamentoFactory,
    private readonly pedidos: PedidoService,
  ) {}

  receber = async (req: Request, res: Response) => {
    const metodo = z.enum(['pix', 'cartao']).parse(req.params.metodo).toUpperCase();
    const eventos = this.factory.criar(metodo).interpretarWebhook(req.headers, req.rawBody ?? Buffer.from(''));
    const resultados = [];
    for (const evento of eventos) resultados.push(await this.pedidos.processarEventoPagamento(evento));
    res.json({ recebido: true, resultados });
  };
}

/**
 * Rotas que SIMULAM o lado de fora (app do banco, formulário de cartão do gateway).
 * Só existem no modo sandbox — numa integração real esse papel é do provedor.
 */
export class SandboxController {
  constructor(
    private readonly pix: PixProviderSDK,
    private readonly cartao: CartaoProviderSDK,
  ) {}

  pagarPix = async (req: Request, res: Response) => {
    await this.pix.simularPagamento(z.string().parse(req.params.txid));
    res.json({ ok: true });
  };

  tokenizarCartao = async (req: Request, res: Response) => {
    const dados = z.object({ numero: z.string(), mesValidade: z.coerce.number(), anoValidade: z.coerce.number(), cvv: z.string() }).parse(req.body);
    try {
      res.status(201).json(this.cartao.tokenizar({ number: dados.numero, exp_month: dados.mesValidade, exp_year: dados.anoValidade, cvc: dados.cvv }));
    } catch {
      throw new ErroValidacao('Cartão inválido');
    }
  };

  /** Liga/desliga a simulação de gateway fora do ar (demonstração do RNF11). */
  falhas = async (req: Request, res: Response) => {
    const { pix, cartao } = z.object({ pix: z.boolean().optional(), cartao: z.boolean().optional() }).parse(req.body);
    if (pix !== undefined) this.pix.foraDoAr = pix;
    if (cartao !== undefined) this.cartao.foraDoAr = cartao;
    res.json({ pixForaDoAr: this.pix.foraDoAr, cartaoForaDoAr: this.cartao.foraDoAr });
  };
}
