import type { Db } from '../database/Database.js';
import type { Eventos } from '../events/eventos.js';
import type { Prisma } from '../generated/prisma/client.js';

/**
 * RNF12 — registro de auditoria. Mais um ouvinte do EventBus (Observer):
 * nenhuma regra de negócio precisou ser alterada para auditar.
 */
export class AuditoriaService {
  constructor(private readonly db: Db) {}

  ouvir(eventos: Eventos) {
    eventos.on('pedido.status_alterado', (e) =>
      this.registrar(e.atorId, e.de ? 'PEDIDO_STATUS' : 'PEDIDO_CRIADO', 'pedido', e.pedidoId, { de: e.de, para: e.para, motivo: e.motivo }),
    );
    eventos.on('produto.preco_alterado', (e) => this.registrar(e.atorId, 'PRODUTO_PRECO', 'produto', e.produtoId, { de: e.de, para: e.para }));
    eventos.on('produto.esgotado', (e) => this.registrar(e.atorId, e.esgotado ? 'PRODUTO_ESGOTADO' : 'PRODUTO_DISPONIVEL', 'produto', e.produtoId));
    eventos.on('pagamento.estornado', (e) => this.registrar(null, 'PAGAMENTO_ESTORNADO', 'pagamento', e.pagamentoId, { pedidoId: e.pedidoId, valorCentavos: e.valorCentavos }));
    eventos.on('usuario.alterado', (e) => this.registrar(e.atorId, e.acao, 'usuario', e.usuarioId, e.detalhes));
  }

  async registrar(usuarioId: string | null, acao: string, entidade: string, entidadeId: string, detalhes?: Prisma.InputJsonValue) {
    await this.db.logAuditoria.create({ data: { usuarioId, acao, entidade, entidadeId, detalhes } });
  }

  listar(filtro: { entidade?: string; entidadeId?: string; pagina: number }) {
    const where = { entidade: filtro.entidade, entidadeId: filtro.entidadeId };
    return this.db.logAuditoria.findMany({
      where,
      orderBy: { dataHora: 'desc' },
      take: 50,
      skip: (filtro.pagina - 1) * 50,
      include: { usuario: { select: { nome: true, perfil: true } } },
    });
  }
}
