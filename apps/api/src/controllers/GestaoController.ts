import type { Request, Response } from 'express';
import { z } from 'zod';
import type { UsuarioService } from '../services/UsuarioService.js';
import type { RelatorioService } from '../services/RelatorioService.js';
import type { AuditoriaService } from '../services/AuditoriaService.js';
import { UsuarioView } from '../views/UsuarioView.js';
import { ator } from '../middlewares/autenticacao.js';
import { ErroValidacao } from '../shared/erros.js';

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use AAAA-MM-DD');

/** RF17 — funcionários. */
export class FuncionarioController {
  constructor(private readonly usuarios: UsuarioService) {}
  listar = async (_req: Request, res: Response) => res.json((await this.usuarios.listarFuncionarios()).map(UsuarioView.toJSON));
  criar = async (req: Request, res: Response) => {
    const d = z
      .object({ nome: z.string().trim().min(2), email: z.email(), senha: z.string().min(8).max(72), perfil: z.enum(['ATENDENTE', 'ADMIN']) })
      .parse(req.body);
    res.status(201).json(UsuarioView.toJSON(await this.usuarios.criarFuncionario(ator(req), d)));
  };
  atualizar = async (req: Request, res: Response) => {
    const d = z.object({ ativo: z.boolean().optional(), perfil: z.enum(['ATENDENTE', 'ADMIN']).optional() }).parse(req.body);
    res.json(UsuarioView.toJSON(await this.usuarios.atualizarFuncionario(ator(req), z.string().uuid().parse(req.params.id), d)));
  };
}

/** Conta do próprio usuário: preferências de notificação (RF07) e LGPD (RNF07). */
export class ContaController {
  constructor(private readonly usuarios: UsuarioService) {}
  preferencias = async (req: Request, res: Response) => {
    const d = z.object({ canalNotificacao: z.enum(['EMAIL', 'PUSH']) }).parse(req.body);
    res.json(UsuarioView.toJSON(await this.usuarios.alterarPreferencias(ator(req), d)));
  };
  exportar = async (req: Request, res: Response) => {
    res.attachment('meus-dados-cantina-express.json').json(await this.usuarios.exportarDados(ator(req)));
  };
  excluir = async (req: Request, res: Response) => {
    await this.usuarios.excluirConta(ator(req));
    res.status(204).end();
  };
}

/** RF13 — relatório de vendas (JSON, CSV ou PDF). */
export class RelatorioController {
  constructor(private readonly relatorios: RelatorioService) {}
  vendas = async (req: Request, res: Response) => {
    const q = z.object({ de: dia, ate: dia, formato: z.enum(['json', 'csv', 'pdf']).default('json') }).parse(req.query);
    if (q.de > q.ate) throw new ErroValidacao('A data inicial deve ser anterior à final');
    const r = await this.relatorios.vendas(q.de, q.ate);
    const nome = `vendas-${q.de}-a-${q.ate}`;
    if (q.formato === 'csv') return res.type('text/csv; charset=utf-8').attachment(`${nome}.csv`).send(this.relatorios.paraCsv(r));
    if (q.formato === 'pdf') return res.type('application/pdf').attachment(`${nome}.pdf`).send(await this.relatorios.paraPdf(r));
    res.json(r);
  };
}

/** RNF12 — consulta ao log de auditoria. */
export class AuditoriaController {
  constructor(private readonly auditoria: AuditoriaService) {}
  listar = async (req: Request, res: Response) => {
    const q = z.object({ entidade: z.string().optional(), entidadeId: z.string().optional(), pagina: z.coerce.number().int().min(1).default(1) }).parse(req.query);
    res.json(await this.auditoria.listar(q));
  };
}
