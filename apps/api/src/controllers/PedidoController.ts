import type { Request, Response } from 'express';
import { z } from 'zod';
import type { PedidoService } from '../services/PedidoService.js';
import type { TurnoService } from '../services/TurnoService.js';
import { PedidoView } from '../views/PedidoView.js';
import { ator } from '../middlewares/autenticacao.js';
import { itensSchema } from './CardapioController.js';

const idParam = z.object({ id: z.string().uuid() });
const criarSchema = z.object({ itens: itensSchema, retiradaEm: z.iso.datetime() });
const pagarSchema = z.object({ metodo: z.enum(['PIX', 'CARTAO']), cartaoToken: z.string().optional() });

/** Rotas do cliente (RF04, RF05, RF06, RF08). */
export class PedidoController {
  constructor(
    private readonly pedidos: PedidoService,
    private readonly turnos: TurnoService,
  ) {}

  horarios = async (_req: Request, res: Response) => res.json(await this.turnos.disponiveis());

  criar = async (req: Request, res: Response) => {
    const pedido = await this.pedidos.criar(ator(req), criarSchema.parse(req.body));
    res.status(201).json(PedidoView.paraCliente(pedido));
  };

  pagar = async (req: Request, res: Response) => {
    const { id } = idParam.parse(req.params);
    await this.pedidos.pagar(ator(req), id, pagarSchema.parse(req.body));
    res.status(201).json(PedidoView.paraCliente(await this.pedidos.detalhar(ator(req), id)));
  };

  detalhar = async (req: Request, res: Response) => {
    const a = ator(req);
    const pedido = await this.pedidos.detalhar(a, idParam.parse(req.params).id);
    res.json(a.perfil === 'CLIENTE' ? PedidoView.paraCliente(pedido) : PedidoView.paraCozinha(pedido));
  };

  /** RF14 — monta o carrinho de um pedido anterior com o que ainda está disponível, a preços atuais. */
  repetir = async (req: Request, res: Response) => res.json(await this.pedidos.repetir(ator(req), idParam.parse(req.params).id));

  meus = async (req: Request, res: Response) => res.json((await this.pedidos.meus(ator(req))).map(PedidoView.paraCliente));

  cancelar = async (req: Request, res: Response) => {
    const { id } = idParam.parse(req.params);
    await this.pedidos.cancelarPeloCliente(ator(req), id);
    res.json(PedidoView.paraCliente(await this.pedidos.detalhar(ator(req), id)));
  };
}

/** Rotas da cozinha/atendimento (RF09, RF10, RF16). */
export class CozinhaController {
  constructor(private readonly pedidos: PedidoService) {}

  fila = async (_req: Request, res: Response) => res.json((await this.pedidos.fila()).map(PedidoView.paraCozinha));

  mudarStatus = async (req: Request, res: Response) => {
    const { status } = z.object({ status: z.enum(['EM_PREPARO', 'PRONTO']) }).parse(req.body);
    await this.pedidos.avancar(ator(req), idParam.parse(req.params).id, status);
    res.status(204).end();
  };

  retirada = async (req: Request, res: Response) => {
    const { codigo } = z.object({ codigo: z.string().regex(/^\d{4}$/, 'O código tem 4 dígitos') }).parse(req.body);
    await this.pedidos.confirmarRetirada(ator(req), idParam.parse(req.params).id, codigo);
    res.status(204).end();
  };

  cancelar = async (req: Request, res: Response) => {
    const { motivo } = z.object({ motivo: z.string().trim().min(3, 'Informe o motivo').max(200) }).parse(req.body);
    await this.pedidos.cancelarPelaCantina(ator(req), idParam.parse(req.params).id, motivo);
    res.status(204).end();
  };
}
