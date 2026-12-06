import { describe, expect, it } from 'vitest';
import { PagamentoFactory } from '../../src/payments/PagamentoFactory.js';
import { CartaoGatewayAdapter, PixGatewayAdapter } from '../../src/payments/adapters.js';
import { PixProviderSDK } from '../../src/payments/sandbox/PixProviderSDK.js';
import { CartaoProviderSDK } from '../../src/payments/sandbox/CartaoProviderSDK.js';
import { assinar } from '../../src/payments/sandbox/assinatura.js';
import type { GatewayPagamento } from '../../src/payments/GatewayPagamento.js';
import { ErroValidacao, NaoAutenticadoError, ServicoIndisponivelError } from '../../src/shared/erros.js';

const semRede = async () => {};

describe('Adapter de Pix', () => {
  it('traduz centavos para o formato do provedor ("20.00") e devolve o txid como referência', async () => {
    const sdk = new PixProviderSDK('http://x', 's', semRede);
    const adapter = new PixGatewayAdapter(sdk, 's', 1000);
    const cob = await adapter.cobrar({ pedidoId: 'p', valorCentavos: 2000, descricao: 'teste' });
    expect(sdk.consultar(cob.referencia)?.valor.original).toBe('20.00');
    expect(cob.pixCopiaECola).toContain('BR.GOV.BCB.PIX');
  });

  it('traduz o webhook do padrão Bacen ({ pix: [...] }) para o nosso evento', () => {
    const adapter = new PixGatewayAdapter(new PixProviderSDK('http://x', 's', semRede), 's', 1000);
    const corpo = Buffer.from(JSON.stringify({ pix: [{ txid: 'abc', valor: '20.00' }] }));
    expect(adapter.interpretarWebhook({ 'x-pix-signature': assinar('s', corpo) }, corpo)[0]).toMatchObject({ referencia: 'abc', tipo: 'CONFIRMADO' });
  });

  it('recusa webhook com assinatura falsa (alguém fingindo ser o banco)', () => {
    const adapter = new PixGatewayAdapter(new PixProviderSDK('http://x', 's', semRede), 's', 1000);
    const corpo = Buffer.from(JSON.stringify({ pix: [{ txid: 'abc', valor: '20.00' }] }));
    expect(() => adapter.interpretarWebhook({ 'x-pix-signature': assinar('outro', corpo) }, corpo)).toThrow(NaoAutenticadoError);
  });

  it('RNF11: gateway lento além do prazo → 503 (ServicoIndisponivel)', async () => {
    const sdk = new PixProviderSDK('http://x', 's', semRede);
    sdk.atrasoMs = 200;
    const adapter = new PixGatewayAdapter(sdk, 's', 50);
    await expect(adapter.cobrar({ pedidoId: 'p', valorCentavos: 100, descricao: '' })).rejects.toBeInstanceOf(ServicoIndisponivelError);
  });
});

describe('Adapter de cartão', () => {
  it('usa o token (nunca o número do cartão) e traduz os eventos da operadora', async () => {
    const sdk = new CartaoProviderSDK('http://x', 's', semRede);
    const adapter = new CartaoGatewayAdapter(sdk, 's', 1000);
    const token = sdk.tokenizar({ number: '4111 1111 1111 1111', exp_month: 12, exp_year: 2030, cvc: '123' });
    const cob = await adapter.cobrar({ pedidoId: 'p', valorCentavos: 2000, cartaoToken: token.id });
    expect(cob.referencia).toMatch(/^pi_/);
    const corpo = Buffer.from(JSON.stringify({ type: 'payment_intent.payment_failed', data: { object: { id: cob.referencia } } }));
    expect(adapter.interpretarWebhook({ 'x-card-signature': assinar('s', corpo) }, corpo)[0].tipo).toBe('RECUSADO');
  });

  it('sem token → erro de validação', async () => {
    const adapter = new CartaoGatewayAdapter(new CartaoProviderSDK('http://x', 's', semRede), 's', 1000);
    await expect(adapter.cobrar({ pedidoId: 'p', valorCentavos: 1 })).rejects.toBeInstanceOf(ErroValidacao);
  });
});

describe('PagamentoFactory (Factory + OCP)', () => {
  it('cria o adapter do método escolhido', () => {
    const f = new PagamentoFactory().registrar('PIX', () => new PixGatewayAdapter(new PixProviderSDK('', '', semRede), '', 1));
    expect(f.criar('PIX')).toBeInstanceOf(PixGatewayAdapter);
  });

  it('RNF08: um novo meio de pagamento entra só com uma classe nova + registro', async () => {
    class VrGateway implements GatewayPagamento {
      readonly metodo = 'PIX' as const;
      async cobrar() {
        return { referencia: 'vr-1' };
      }
      async estornar() {}
      interpretarWebhook() {
        return [];
      }
    }
    const f = new PagamentoFactory().registrar('VR', () => new VrGateway());
    expect(await f.criar('VR').cobrar({ pedidoId: 'p', valorCentavos: 100, descricao: '' })).toEqual({ referencia: 'vr-1' });
  });

  it('método desconhecido → erro de validação', () => {
    expect(() => new PagamentoFactory().criar('BITCOIN')).toThrow(ErroValidacao);
  });
});
