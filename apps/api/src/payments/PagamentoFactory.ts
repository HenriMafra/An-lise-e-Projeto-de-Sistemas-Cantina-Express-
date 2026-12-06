import type { MetodoPagamento } from '../generated/prisma/client.js';
import type { GatewayPagamento } from './GatewayPagamento.js';
import { ErroValidacao } from '../shared/erros.js';

/**
 * PADRÃO FACTORY — entrega o GatewayPagamento certo para o método escolhido pelo
 * cliente, sem if/else espalhado pelo código.
 *
 * OCP (RNF08): para aceitar um novo meio (ex.: VR), cria-se uma classe nova
 * (VrGatewayAdapter) e registra-se aqui. Nenhuma regra de negócio muda.
 */
export class PagamentoFactory {
  private registro = new Map<string, () => GatewayPagamento>();

  registrar(metodo: MetodoPagamento | string, fabrica: () => GatewayPagamento) {
    this.registro.set(metodo, fabrica);
    return this;
  }

  criar(metodo: string): GatewayPagamento {
    const fabrica = this.registro.get(metodo);
    if (!fabrica) throw new ErroValidacao(`Método de pagamento não suportado: ${metodo}`);
    return fabrica();
  }

  metodos() {
    return [...this.registro.keys()];
  }
}
