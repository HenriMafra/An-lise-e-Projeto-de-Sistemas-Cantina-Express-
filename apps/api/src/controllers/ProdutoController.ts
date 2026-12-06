import type { Request, Response } from 'express';
import { z } from 'zod';
import type { ProdutoAdmin } from '../services/ProdutoService.js';
import { ator } from '../middlewares/autenticacao.js';

const centavos = z.number().int().min(0).max(100_000);
const produtoSchema = z.object({
  nome: z.string().trim().min(2).max(80),
  descricao: z.string().trim().max(300).optional(),
  categoria: z.string().trim().min(2).max(40).optional(),
  precoCentavos: centavos,
  fotoUrl: z.url().nullable().optional(),
  ativo: z.boolean().optional(),
  adicionais: z.array(z.string().uuid()).optional(),
});
const adicionalSchema = z.object({ nome: z.string().trim().min(2).max(60), precoCentavos: centavos, ativo: z.boolean().optional() });
const idParam = z.object({ id: z.string().uuid() });

/**
 * RF11/RF12. O controller recebe um ProdutoAdmin — na prática o
 * ProdutoServiceProtectionProxy — e nem sabe que é um proxy (DIP).
 */
export class ProdutoController {
  constructor(private readonly produtos: ProdutoAdmin) {}

  listar = async (req: Request, res: Response) => res.json(await this.produtos.listar(ator(req)));
  criar = async (req: Request, res: Response) => res.status(201).json(await this.produtos.criar(produtoSchema.parse(req.body), ator(req)));
  atualizar = async (req: Request, res: Response) =>
    res.json(await this.produtos.atualizar(idParam.parse(req.params).id, produtoSchema.partial().parse(req.body), ator(req)));
  desativar = async (req: Request, res: Response) => {
    await this.produtos.desativar(idParam.parse(req.params).id, ator(req));
    res.status(204).end();
  };
  marcarEsgotado = async (req: Request, res: Response) => {
    const { esgotado } = z.object({ esgotado: z.boolean() }).parse(req.body);
    await this.produtos.marcarEsgotado(idParam.parse(req.params).id, esgotado, ator(req));
    res.status(204).end();
  };
  listarAdicionais = async (req: Request, res: Response) => res.json(await this.produtos.listarAdicionais(ator(req)));
  criarAdicional = async (req: Request, res: Response) =>
    res.status(201).json(await this.produtos.criarAdicional(adicionalSchema.parse(req.body), ator(req)));
  atualizarAdicional = async (req: Request, res: Response) =>
    res.json(await this.produtos.atualizarAdicional(idParam.parse(req.params).id, adicionalSchema.partial().parse(req.body), ator(req)));
}
