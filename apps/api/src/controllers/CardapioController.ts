import type { Request, Response } from 'express';
import { z } from 'zod';
import type { CardapioLeitura } from '../services/CardapioService.js';
import type { CalculadoraPreco } from '../services/CalculadoraPreco.js';

export const itensSchema = z
  .array(
    z.object({
      produtoId: z.string().uuid(),
      quantidade: z.number().int().min(1).max(20),
      adicionais: z.array(z.string().uuid()).max(10).default([]),
    }),
  )
  .min(1, 'O carrinho está vazio')
  .max(30);

export class CardapioController {
  constructor(
    private readonly cardapio: CardapioLeitura,
    private readonly calculadora: CalculadoraPreco,
  ) {}

  /** GET /api/cardapio (RF02) — passa pelo Proxy de cache. */
  obter = async (_req: Request, res: Response) => {
    res.set('Cache-Control', 'no-cache');
    res.json(await this.cardapio.obter());
  };

  /** POST /api/carrinho/cotacao (RF03) — o servidor calcula o preço com os Decorators. */
  cotar = async (req: Request, res: Response) => {
    const itens = itensSchema.parse(req.body?.itens);
    res.json(await this.calculadora.cotar(itens));
  };
}
