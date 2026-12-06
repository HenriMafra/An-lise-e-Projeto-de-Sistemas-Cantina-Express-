import { randomBytes } from 'node:crypto';
import type { Db } from '../database/Database.js';
import type { Eventos } from '../events/eventos.js';
import type { CanalNotificacao } from '../generated/prisma/client.js';
import type { Ator } from '../shared/tipos.js';
import { AuthService } from './AuthService.js';
import { STATUS_ABERTOS } from '../domain/StatusPedido.js';
import { ConflitoError, NaoEncontradoError, RegraNegocioError } from '../shared/erros.js';

/** RF17 (funcionários) e a conta do próprio usuário: preferências e LGPD (RNF07). */
export class UsuarioService {
  constructor(
    private readonly db: Db,
    private readonly eventos: Eventos,
  ) {}

  // ─── RF17: funcionários (somente admin) ───
  listarFuncionarios() {
    return this.db.usuario.findMany({ where: { perfil: { in: ['ATENDENTE', 'ADMIN'] } }, orderBy: { nome: 'asc' } });
  }

  /** Funcionário não precisa de e-mail institucional; a conta já nasce confirmada pelo admin. */
  async criarFuncionario(ator: Ator, d: { nome: string; email: string; senha: string; perfil: 'ATENDENTE' | 'ADMIN' }) {
    const email = d.email.trim().toLowerCase();
    if (await this.db.usuario.findUnique({ where: { email } })) throw new ConflitoError('E-mail já cadastrado');
    const u = await this.db.usuario.create({
      data: { nome: d.nome, email, perfil: d.perfil, senhaHash: await AuthService.hashSenha(d.senha), emailConfirmado: true },
    });
    this.eventos.emit('usuario.alterado', { usuarioId: u.id, atorId: ator.id, acao: 'FUNCIONARIO_CRIADO', detalhes: { perfil: d.perfil } });
    return u;
  }

  async atualizarFuncionario(ator: Ator, id: string, d: { ativo?: boolean; perfil?: 'ATENDENTE' | 'ADMIN' }) {
    const u = await this.db.usuario.findUnique({ where: { id } });
    if (!u || u.perfil === 'CLIENTE') throw new NaoEncontradoError('Funcionário');
    if (id === ator.id && (d.ativo === false || d.perfil === 'ATENDENTE')) throw new RegraNegocioError('Você não pode desativar ou rebaixar a própria conta');
    const atualizado = await this.db.usuario.update({ where: { id }, data: d });
    this.eventos.emit('usuario.alterado', {
      usuarioId: id,
      atorId: ator.id,
      acao: d.ativo === false ? 'FUNCIONARIO_DESATIVADO' : 'FUNCIONARIO_ALTERADO',
      detalhes: { ativo: atualizado.ativo, perfil: atualizado.perfil },
    });
    return atualizado;
  }

  // ─── Conta do próprio usuário ───
  async alterarPreferencias(ator: Ator, d: { canalNotificacao: CanalNotificacao }) {
    return this.db.usuario.update({ where: { id: ator.id }, data: d });
  }

  /** LGPD art. 18 — direito de acesso: exporta os dados pessoais do titular. */
  async exportarDados(ator: Ator) {
    const u = await this.db.usuario.findUniqueOrThrow({
      where: { id: ator.id },
      include: { pedidos: { include: { itens: { include: { adicionais: true } }, pagamentos: { select: { metodo: true, status: true, valorCentavos: true, criadoEm: true } } } } },
    });
    const { senhaHash: _omitida, ...dados } = u;
    return { geradoEm: new Date().toISOString(), ...dados };
  }

  /**
   * LGPD — exclusão da conta (RNF07). Os dados pessoais são apagados/substituídos,
   * mas os pedidos ficam (anonimizados) porque o relatório de vendas (RF13) e a
   * contabilidade da cantina precisam deles.
   */
  async excluirConta(ator: Ator) {
    const abertos = await this.db.pedido.count({ where: { usuarioId: ator.id, status: { in: STATUS_ABERTOS } } });
    if (abertos) throw new RegraNegocioError('Você tem pedidos em andamento. Conclua ou cancele antes de excluir a conta.');
    await this.db.usuario.update({
      where: { id: ator.id },
      data: {
        nome: 'Usuário removido',
        email: `removido-${ator.id}@anonimizado.invalid`,
        senhaHash: randomBytes(32).toString('hex'), // não é um hash bcrypt válido → impossível entrar
        ativo: false,
        anonimizadoEm: new Date(),
      },
    });
    this.eventos.emit('usuario.alterado', { usuarioId: ator.id, atorId: ator.id, acao: 'CONTA_EXCLUIDA_LGPD' });
  }
}
