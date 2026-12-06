import { randomBytes, randomUUID } from 'node:crypto';
import { assinar } from './assinatura.js';

/**
 * SDK SIMULADO de um provedor de Pix (sistema EXTERNO — não podemos alterar a API dele).
 * O formato imita o padrão do Pix do Banco Central: cobrança com "txid", valor em
 * string ("20.00") e webhook com uma lista "pix": [{ txid, endToEndId, valor }].
 */
export interface CobrancaPix {
  txid: string;
  valor: { original: string };
  status: 'ATIVA' | 'CONCLUIDA' | 'REMOVIDA_PELO_USUARIO_RECEBEDOR';
  pixCopiaECola: string;
}

export class PixProviderSDK {
  private cobrancas = new Map<string, CobrancaPix>();
  foraDoAr = false;
  atrasoMs = 0;

  constructor(
    private readonly urlWebhook: string,
    private readonly segredoWebhook: string,
    private readonly entregar: (url: string, corpo: string, cabecalhos: Record<string, string>) => Promise<unknown> = enviarHttp,
  ) {}

  private async simularRede() {
    if (this.atrasoMs) await new Promise((r) => setTimeout(r, this.atrasoMs));
    if (this.foraDoAr) throw new Error('PIX_PROVIDER_UNAVAILABLE');
  }

  async criarCobranca(dados: { calendario: { expiracao: number }; valor: { original: string }; solicitacaoPagador: string }) {
    await this.simularRede();
    const txid = randomBytes(16).toString('hex');
    const cob: CobrancaPix = {
      txid,
      valor: dados.valor,
      status: 'ATIVA',
      pixCopiaECola: `00020126580014BR.GOV.BCB.PIX0136${randomUUID()}5204000053039865405${dados.valor.original}5802BR5915CANTINA EXPRESS6008BRASILIA62290525${txid.slice(0, 25)}6304ABCD`,
    };
    this.cobrancas.set(txid, cob);
    return cob;
  }

  async devolucao(e2eOuTxid: string, dados: { valor: string }) {
    await this.simularRede();
    return { id: `D${randomBytes(8).toString('hex')}`, rtrId: e2eOuTxid, valor: dados.valor, status: 'DEVOLVIDO' };
  }

  /** Simula o cliente pagando no app do banco → o provedor chama o nosso webhook. */
  async simularPagamento(txid: string) {
    const cob = this.cobrancas.get(txid);
    if (!cob) throw new Error('Cobrança não encontrada no provedor');
    cob.status = 'CONCLUIDA';
    const corpo = JSON.stringify({
      pix: [{ endToEndId: `E${randomBytes(15).toString('hex')}`, txid, valor: cob.valor.original, horario: new Date().toISOString() }],
    });
    await this.entregar(this.urlWebhook, corpo, { 'x-pix-signature': assinar(this.segredoWebhook, corpo) });
  }

  consultar(txid: string) {
    return this.cobrancas.get(txid);
  }
}

export async function enviarHttp(url: string, corpo: string, cabecalhos: Record<string, string>) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...cabecalhos }, body: corpo });
  if (!r.ok) throw new Error(`Webhook respondeu ${r.status}`);
}
