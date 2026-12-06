import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { Db } from '../database/Database.js';
import type { Config } from '../config/Config.js';
import type { Mailer } from '../notifications/Mailer.js';
import type { Perfil, Usuario } from '../generated/prisma/client.js';
import { ConflitoError, ErroValidacao, NaoAutenticadoError, RegraNegocioError } from '../shared/erros.js';

const CUSTO_BCRYPT = 10;

export interface TokenPayload {
  sub: string;
  perfil: Perfil;
  nome: string;
  tipo: 'acesso';
}

/**
 * Cadastro, confirmação de e-mail e login (RF01, RNF05).
 * Senhas: bcrypt (hash lento + salt) → o banco nunca guarda a senha.
 * Sessão: JWT assinado com expiração → a API não guarda sessão em memória (RNF03).
 */
export class AuthService {
  constructor(
    private readonly db: Db,
    private readonly config: Config,
    private readonly mailer: Mailer,
  ) {}

  dominioPermitido(email: string) {
    const dominio = email.split('@')[1]?.toLowerCase();
    return !!dominio && this.config.dominiosInstitucionais.includes(dominio);
  }

  async cadastrar(dados: { nome: string; email: string; senha: string }) {
    const email = dados.email.trim().toLowerCase();
    if (!this.dominioPermitido(email)) {
      throw new ErroValidacao(`Use seu e-mail institucional (${this.config.dominiosInstitucionais.map((d) => '@' + d).join(' ou ')})`);
    }
    if (await this.db.usuario.findUnique({ where: { email } })) throw new ConflitoError('E-mail já cadastrado');

    const usuario = await this.db.usuario.create({
      data: { nome: dados.nome.trim(), email, senhaHash: await bcrypt.hash(dados.senha, CUSTO_BCRYPT), perfil: 'CLIENTE' },
    });
    await this.enviarConfirmacao(usuario);
    return usuario;
  }

  async enviarConfirmacao(usuario: Usuario) {
    const token = jwt.sign({ sub: usuario.id, tipo: 'confirmar-email' }, this.config.jwtSecret, { expiresIn: '24h' });
    const link = `${this.config.apiUrl}/api/auth/confirmar-email?token=${token}`;
    await this.mailer.enviar({
      para: usuario.email,
      assunto: 'Confirme seu e-mail — Cantina Express',
      texto: `Olá, ${usuario.nome}! Para ativar sua conta, acesse:\n${link}\nO link vale por 24 horas.`,
      html: `<p>Olá, ${usuario.nome}!</p><p><a href="${link}">Clique aqui para ativar sua conta</a>. O link vale por 24 horas.</p>`,
    });
    return link;
  }

  async confirmarEmail(token: string) {
    let payload: { sub: string; tipo: string };
    try {
      payload = jwt.verify(token, this.config.jwtSecret) as typeof payload;
    } catch {
      throw new ErroValidacao('Link de confirmação inválido ou expirado');
    }
    if (payload.tipo !== 'confirmar-email') throw new ErroValidacao('Link de confirmação inválido');
    return this.db.usuario.update({ where: { id: payload.sub }, data: { emailConfirmado: true } });
  }

  async login(emailInformado: string, senha: string) {
    const email = emailInformado.trim().toLowerCase();
    const usuario = await this.db.usuario.findUnique({ where: { email } });
    // Mesma mensagem para "não existe" e "senha errada": não revela quais e-mails estão cadastrados.
    if (!usuario || !(await bcrypt.compare(senha, usuario.senhaHash))) throw new NaoAutenticadoError('E-mail ou senha inválidos');
    if (!usuario.ativo) throw new NaoAutenticadoError('Conta desativada');
    if (usuario.perfil === 'CLIENTE' && !usuario.emailConfirmado) {
      throw new RegraNegocioError('Confirme seu e-mail pelo link enviado antes de entrar', 'EMAIL_NAO_CONFIRMADO');
    }
    return { token: this.gerarToken(usuario), usuario };
  }

  gerarToken(usuario: Pick<Usuario, 'id' | 'perfil' | 'nome'>) {
    const payload: TokenPayload = { sub: usuario.id, perfil: usuario.perfil, nome: usuario.nome, tipo: 'acesso' };
    return jwt.sign(payload, this.config.jwtSecret, { expiresIn: this.config.jwtExpiracao as SignOptions['expiresIn'] });
  }

  verificarToken(token: string): TokenPayload {
    try {
      const payload = jwt.verify(token, this.config.jwtSecret) as TokenPayload;
      if (payload.tipo !== 'acesso') throw new Error();
      return payload;
    } catch {
      throw new NaoAutenticadoError('Sessão inválida ou expirada');
    }
  }

  static hashSenha(senha: string) {
    return bcrypt.hash(senha, CUSTO_BCRYPT);
  }
}
