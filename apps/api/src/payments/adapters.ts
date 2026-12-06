import type { Cobranca, EventoPagamento, GatewayPagamento } from './GatewayPagamento.js';
import type { PixProviderSDK } from './sandbox/PixProviderSDK.js';
import type { CartaoProviderSDK } from './sandbox/CartaoProviderSDK.js';
import { assinaturaValida } from './sandbox/assinatura.js';
import { ErroValidacao, NaoAutenticadoError, ServicoIndisponivelError } from '../shared/erros.js';

/** Se o gateway não responde no prazo, tratamos como fora do ar (RNF11: 30 s). */
async function comPrazo<T>(promessa: Promise<T>, ms: number, nome: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const prazo = new Promise<never>((_, rej) => {
    timer = setTimeout(() => rej(new Error('timeout')), ms);
  });
  try {
    return await Promise.race([promessa, prazo]);
  } catch (e) {
    if (e instanceof ErroValidacao) throw e;
    throw new ServicoIndisponivelError(`O gateway ${nome} não respondeu. Seu pedido continua aguardando pagamento: tente novamente.`);
  } finally {
    clearTimeout(timer);
  }
}

const reaisTexto = (centavos: number) => (centavos / 100).toFixed(2);
const centavosDeTexto = (valor: string) => Math.round(Number(valor) * 100);

/**
 * PADRÃO ADAPTER — traduz a nossa interface (GatewayPagamento) para a API do
 * provedor de Pix (valores em string "20.00", campos em português do Bacen, txid).
 */
export class PixGatewayAdapter implements GatewayPagamento {
  readonly metodo = 'PIX' as const;
  constructor(
    private readonly sdk: PixProviderSDK,
    private readonly segredoWebhook: string,
    private readonly prazoMs: number,
  ) {}

  async cobrar(pedido: { pedidoId: string; valorCentavos: number; descricao: string }): Promise<Cobranca> {
    const cob = await comPrazo(
      this.sdk.criarCobranca({ calendario: { expiracao: 600 }, valor: { original: reaisTexto(pedido.valorCentavos) }, solicitacaoPagador: pedido.descricao }),
      this.prazoMs,
      'Pix',
    );
    return { referencia: cob.txid, pixCopiaECola: cob.pixCopiaECola };
  }

  async estornar(referencia: string, valorCentavos: number) {
    await comPrazo(this.sdk.devolucao(referencia, { valor: reaisTexto(valorCentavos) }), this.prazoMs, 'Pix');
  }

  interpretarWebhook(cabecalhos: Record<string, string | string[] | undefined>, corpo: Buffer): EventoPagamento[] {
    if (!assinaturaValida(this.segredoWebhook, corpo, cabecalhos['x-pix-signature'])) throw new NaoAutenticadoError('Assinatura do webhook inválida');
    const dados = JSON.parse(corpo.toString()) as { pix?: { txid: string; valor: string }[] };
    return (dados.pix ?? []).map((p) => ({ referencia: p.txid, tipo: 'CONFIRMADO' as const, valorCentavos: centavosDeTexto(p.valor) }));
  }
}

/**
 * PADRÃO ADAPTER — traduz a nossa interface para a API da operadora de cartão
 * (centavos em "amount", "payment intents", eventos "payment_intent.succeeded").
 */
export class CartaoGatewayAdapter implements GatewayPagamento {
  readonly metodo = 'CARTAO' as const;
  constructor(
    private readonly sdk: CartaoProviderSDK,
    private readonly segredoWebhook: string,
    private readonly prazoMs: number,
  ) {}

  async cobrar(pedido: { pedidoId: string; valorCentavos: number; cartaoToken?: string }): Promise<Cobranca> {
    if (!pedido.cartaoToken) throw new ErroValidacao('Token do cartão obrigatório');
    try {
      const intent = await comPrazo(
        this.sdk.paymentIntentsCreate({ amount: pedido.valorCentavos, currency: 'brl', payment_method: pedido.cartaoToken, metadata: { pedidoId: pedido.pedidoId } }),
        this.prazoMs,
        'de cartão',
      );
      return { referencia: intent.id };
    } catch (e) {
      if (e instanceof Error && (e as { code?: string }).code === 'invalid_request') throw new ErroValidacao('Cartão inválido');
      throw e;
    }
  }

  async estornar(referencia: string, valorCentavos: number) {
    await comPrazo(this.sdk.refundsCreate({ payment_intent: referencia, amount: valorCentavos }), this.prazoMs, 'de cartão');
  }

  interpretarWebhook(cabecalhos: Record<string, string | string[] | undefined>, corpo: Buffer): EventoPagamento[] {
    if (!assinaturaValida(this.segredoWebhook, corpo, cabecalhos['x-card-signature'])) throw new NaoAutenticadoError('Assinatura do webhook inválida');
    const evento = JSON.parse(corpo.toString()) as { type: string; data: { object: { id: string } } };
    const mapa: Record<string, EventoPagamento['tipo']> = { 'payment_intent.succeeded': 'CONFIRMADO', 'payment_intent.payment_failed': 'RECUSADO' };
    const tipo = mapa[evento.type];
    return tipo ? [{ referencia: evento.data.object.id, tipo }] : [];
  }
}
