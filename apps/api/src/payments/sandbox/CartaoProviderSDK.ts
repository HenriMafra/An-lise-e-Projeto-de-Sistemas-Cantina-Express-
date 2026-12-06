import { randomBytes } from 'node:crypto';
import { assinar } from './assinatura.js';
import { enviarHttp } from './PixProviderSDK.js';

/**
 * SDK SIMULADO de uma operadora de cartão (sistema EXTERNO), num estilo bem diferente
 * do Pix: valores em centavos ("amount"), "payment intents", eventos em inglês.
 *
 * Os dados do cartão são TOKENIZADOS pelo próprio gateway (o navegador manda o número
 * direto para ele) — a API da cantina só recebe o token "tok_..." (RNF07 / PCI).
 * Cartões de teste: 4111 1111 1111 1111 → aprovado; 4000 0000 0000 0002 → recusado.
 */
interface Intent {
  id: string;
  amount: number;
  status: 'processing' | 'succeeded' | 'failed' | 'canceled' | 'refunded';
}

export class CartaoProviderSDK {
  private tokens = new Map<string, { ultimos4: string; recusar: boolean }>();
  private intents = new Map<string, Intent>();
  foraDoAr = false;
  atrasoMs = 0;
  /** Tempo até a operadora "processar" e mandar o webhook (simula o mundo real). */
  processamentoMs = 1500;

  constructor(
    private readonly urlWebhook: string,
    private readonly segredoWebhook: string,
    private readonly entregar = enviarHttp,
  ) {}

  private async simularRede() {
    if (this.atrasoMs) await new Promise((r) => setTimeout(r, this.atrasoMs));
    if (this.foraDoAr) throw Object.assign(new Error('card provider unavailable'), { code: 'service_unavailable' });
  }

  tokenizar(card: { number: string; exp_month: number; exp_year: number; cvc: string }) {
    const numero = card.number.replace(/\D/g, '');
    if (numero.length < 13 || card.cvc.length < 3) throw new Error('invalid_card');
    const id = `tok_${randomBytes(12).toString('hex')}`;
    this.tokens.set(id, { ultimos4: numero.slice(-4), recusar: numero === '4000000000000002' });
    return { id, card: { last4: numero.slice(-4) } };
  }

  async paymentIntentsCreate(params: { amount: number; currency: 'brl'; payment_method: string; metadata: Record<string, string> }) {
    await this.simularRede();
    const token = this.tokens.get(params.payment_method);
    if (!token) throw Object.assign(new Error('invalid payment_method'), { code: 'invalid_request' });
    const intent: Intent = { id: `pi_${randomBytes(12).toString('hex')}`, amount: params.amount, status: 'processing' };
    this.intents.set(intent.id, intent);
    setTimeout(() => {
      intent.status = token.recusar ? 'failed' : 'succeeded';
      const corpo = JSON.stringify({ type: `payment_intent.${token.recusar ? 'payment_failed' : 'succeeded'}`, data: { object: { id: intent.id, amount: intent.amount } } });
      this.entregar(this.urlWebhook, corpo, { 'x-card-signature': assinar(this.segredoWebhook, corpo) }).catch((e) => console.error('[sandbox cartão] webhook falhou:', e.message));
    }, this.processamentoMs).unref();
    return { id: intent.id, status: intent.status };
  }

  async refundsCreate(params: { payment_intent: string; amount: number }) {
    await this.simularRede();
    const intent = this.intents.get(params.payment_intent);
    if (intent) intent.status = 'refunded';
    return { id: `re_${randomBytes(8).toString('hex')}`, status: 'succeeded' };
  }
}
