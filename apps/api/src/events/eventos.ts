import { EventBus } from './EventBus.js';

/** Catálogo de eventos de domínio do sistema. */
export interface EventosDominio {
  'cardapio.alterado': { produtoId?: string; motivo: string };
  'produto.esgotado': { produtoId: string; esgotado: boolean; atorId: string };
  'produto.preco_alterado': { produtoId: string; de: number; para: number; atorId: string };
}

export type Eventos = EventBus<EventosDominio>;
export const criarEventBus = () => new EventBus<EventosDominio>();
