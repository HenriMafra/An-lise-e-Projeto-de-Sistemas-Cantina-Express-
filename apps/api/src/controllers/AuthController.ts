import type { Request, Response } from 'express';
import { z } from 'zod';
import type { AuthService } from '../services/AuthService.js';
import type { Db } from '../database/Database.js';
import type { Config } from '../config/Config.js';
import { UsuarioView } from '../views/UsuarioView.js';
import { ator } from '../middlewares/autenticacao.js';
import { NaoEncontradoError } from '../shared/erros.js';

const cadastroSchema = z.object({
  nome: z.string().trim().min(2, 'Informe seu nome'),
  email: z.email('E-mail inválido'),
  senha: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres').max(72),
});
const loginSchema = z.object({ email: z.string().min(1), senha: z.string().min(1) });

/**
 * CONTROLLER (MVC): recebe a requisição, valida a entrada, chama o service e
 * devolve a View. Não contém regra de negócio.
 */
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: Db,
    private readonly config: Config,
  ) {}

  cadastrar = async (req: Request, res: Response) => {
    const usuario = await this.auth.cadastrar(cadastroSchema.parse(req.body));
    res.status(201).json({ usuario: UsuarioView.toJSON(usuario), mensagem: 'Enviamos um link de confirmação para o seu e-mail.' });
  };

  confirmarEmail = async (req: Request, res: Response) => {
    const token = z.string().min(1).parse(req.query.token);
    try {
      await this.auth.confirmarEmail(token);
      res.redirect(`${this.config.webUrl}/entrar?confirmado=1`);
    } catch {
      res.redirect(`${this.config.webUrl}/entrar?confirmado=0`);
    }
  };

  login = async (req: Request, res: Response) => {
    const { email, senha } = loginSchema.parse(req.body);
    const { token, usuario } = await this.auth.login(email, senha);
    res.json({ token, usuario: UsuarioView.toJSON(usuario) });
  };

  eu = async (req: Request, res: Response) => {
    const usuario = await this.db.usuario.findUnique({ where: { id: ator(req).id } });
    if (!usuario) throw new NaoEncontradoError('Usuário');
    res.json(UsuarioView.toJSON(usuario));
  };
}
