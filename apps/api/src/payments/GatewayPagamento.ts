import type { MetodoPagamento } from '../generated/prisma/client.js';

/**
 * INTERFACE ÚNICA DE PAGAMENTO — é a "interface Pagamento" do documento de arquitetura (Semana 2).
 * (No código se chama GatewayPagamento para não confundir com a tabela Pagamento.)
 *
 * O PedidoService só conhece esta interface (DIP). Pix, cartão ou um mock de teste
 * podem ser usados no lugar um do outro (LSP).
 */
export interface GatewayPagamento {
  readonly metodo: MetodoPagamento;
  /** Cria a cobrança no gateway. A confirmação chega depois, pelo webhook (ADR-02). */
  cobrar(pedido: { pedidoId: string; valorCentavos: number; descricao: string; cartaoToken?: string }): Promise<Cobranca>;
  /** Devolve o valor ao cliente (RF08, RF16, RN07). */
  estornar(referencia: string, valorCentavos: number): Promise<void>;
  /** Confere a assinatura do webhook e traduz o formato do gateway para o nosso. */
  interpretarWebhook(cabecalhos: Record<string, string | string[] | undefined>, corpoBruto: Buffer): EventoPagamento[];
}

export interface Cobranca {
  referencia: string;
  pixCopiaECola?: string;
}

export interface EventoPagamento {
  referencia: string;
  tipo: 'CONFIRMADO' | 'RECUSADO';
}
