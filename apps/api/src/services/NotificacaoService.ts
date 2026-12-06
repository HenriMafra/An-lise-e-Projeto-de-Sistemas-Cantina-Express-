import type { Db } from '../database/Database.js';
import type { Eventos, EventosDominio } from '../events/eventos.js';
import type { NotificadorFactory } from '../notifications/NotificadorFactory.js';
import type { Mensagem } from '../notifications/Notificador.js';

/**
 * RF07 — avisa o cliente pelo canal escolhido. É um OUVINTE do EventBus: o
 * PedidoService não foi alterado para isso (OCP). Também avisa o cancelamento
 * feito pela cantina (RF16) e o fim do turno sem retirada (RN04).
 */
export class NotificacaoService {
  constructor(
    private readonly db: Db,
    private readonly fabrica: NotificadorFactory,
    private readonly webUrl: string,
  ) {}

  ouvir(eventos: Eventos) {
    eventos.on('pedido.status_alterado', (e) => this.aoMudarStatus(e));
  }

  private mensagem(e: EventosDominio['pedido.status_alterado']): Mensagem | null {
    const link = `${this.webUrl}/pedidos/${e.pedidoId}`;
    if (e.para === 'PRONTO') return { titulo: `Pedido #${e.numero} pronto!`, texto: 'Seu pedido está pronto. Vá ao balcão e informe o código de retirada.', link };
    if (e.para === 'CANCELADO' && e.atorId && e.atorId !== e.usuarioId) {
      return { titulo: `Pedido #${e.numero} cancelado pela cantina`, texto: `Motivo: ${e.motivo}. O valor pago será estornado integralmente.`, link };
    }
    if (e.para === 'CANCELADO' && !e.atorId && e.de === 'AGUARDANDO_PAGAMENTO') {
      return { titulo: `Pedido #${e.numero} cancelado`, texto: `${e.motivo}.`, link };
    }
    if (e.para === 'NAO_RETIRADO') return { titulo: `Pedido #${e.numero} não retirado`, texto: 'O turno terminou e o pedido não foi retirado.', link };
    return null;
  }

  async aoMudarStatus(e: EventosDominio['pedido.status_alterado']) {
    const msg = this.mensagem(e);
    if (!msg) return;
    const u = await this.db.usuario.findUnique({ where: { id: e.usuarioId } });
    if (!u || u.anonimizadoEm) return;
    const destinatario = { id: u.id, nome: u.nome.split(' ')[0], email: u.email };
    const notificador = await this.fabrica.criarPara(u.canalNotificacao, destinatario);
    await notificador.enviar(destinatario, msg);
  }
}
