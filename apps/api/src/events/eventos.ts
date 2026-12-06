import { EventBus } from './EventBus.js';
import type { StatusPedido } from '../generated/prisma/client.js';

/** Catálogo de eventos de domínio do sistema. */
export interface EventosDominio {
  'cardapio.alterado': { produtoId?: string; motivo: string };
  'produto.esgotado': { produtoId: string; esgotado: boolean; atorId: string };
  'produto.preco_alterado': { produtoId: string; de: number; para: number; atorId: string };
  /** Toda mudança de status do pedido passa por aqui (tempo real, notificações, auditoria). */
  'pedido.status_alterado': {
    pedidoId: string;
    numero: number;
    usuarioId: string;
    de: StatusPedido | null;
    para: StatusPedido;
    atorId: string | null;
    motivo?: string;
  };
  'pagamento.estornado': { pedidoId: string; pagamentoId: string; valorCentavos: number };
  'usuario.alterado': { usuarioId: string; atorId: string; acao: string; detalhes?: Record<string, string | boolean | null> };
}

export type Eventos = EventBus<EventosDominio>;
export const criarEventBus = () => new EventBus<EventosDominio>();
