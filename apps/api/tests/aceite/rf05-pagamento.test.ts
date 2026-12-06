import { beforeEach, describe, expect, it } from 'vitest';
import { cenarioPedido, criarAmbiente, esperarAte, limparBanco, logarComo, pagarComPix } from '../helpers.js';
import { assinar } from '../../src/payments/sandbox/assinatura.js';

const amb = criarAmbiente();
const { api, c, relogio } = amb;
const fila = async () => (await api().get('/api/cozinha/fila').set((await logarComo(c, 'ATENDENTE')).auth)).body as { id: string }[];

beforeEach(async () => {
  await limparBanco();
  relogio.definir(new Date('2026-12-07T13:00:00Z'));
  c.sdkPix.foraDoAr = false;
  c.sdkCartao.foraDoAr = false;
});

describe('RF05 — Pagar por Pix ou cartão', () => {
  it('o preço é calculado no servidor e copiado para o pedido (RN05)', async () => {
    const { pedido, produto } = await cenarioPedido(amb);
    expect(pedido.totalCentavos).toBe(1700); // 15,00 + ovo 2,00
    expect(pedido.status).toBe('AGUARDANDO_PAGAMENTO');
    await c.db.produto.update({ where: { id: produto.id }, data: { precoCentavos: 9900 } });
    const depois = await c.db.pedido.findUniqueOrThrow({ where: { id: pedido.id } });
    expect(depois.totalCentavos).toBe(1700);
  });

  it('cenário de aceite: só vai para a cozinha depois que o gateway confirma o Pix', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    const cobranca = await api().post(`/api/pedidos/${pedido.id}/pagamento`).set(cliente.auth).send({ metodo: 'PIX' });
    expect(cobranca.status).toBe(201);
    expect(cobranca.body.pagamento.pixCopiaECola).toBeTruthy();
    expect(await fila()).toHaveLength(0); // cobrança criada, mas não paga

    await c.sdkPix.simularPagamento(cobranca.body.pagamento.referencia); // banco chama o webhook
    const atualizado = await api().get(`/api/pedidos/${pedido.id}`).set(cliente.auth);
    expect(atualizado.body.status).toBe('PAGO');
    expect((await fila()).map((p) => p.id)).toContain(pedido.id);
  });

  it('cartão aprovado é confirmado pelo webhook da operadora; o banco guarda só a referência', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    const token = (await api().post('/api/sandbox/cartao/tokens').send({ numero: '4111111111111111', mesValidade: 12, anoValidade: 2030, cvv: '123' })).body.id;
    const r = await api().post(`/api/pedidos/${pedido.id}/pagamento`).set(cliente.auth).send({ metodo: 'CARTAO', cartaoToken: token });
    expect(r.status).toBe(201);
    await esperarAte(async () => (await c.db.pedido.findUniqueOrThrow({ where: { id: pedido.id } })).status === 'PAGO');
    const pag = await c.db.pagamento.findFirstOrThrow({ where: { pedidoId: pedido.id } });
    expect(JSON.stringify(pag)).not.toContain('4111'); // RNF07
  });

  it('cartão recusado: o pedido continua aguardando e o cliente pode tentar de novo', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    const token = (await api().post('/api/sandbox/cartao/tokens').send({ numero: '4000000000000002', mesValidade: 12, anoValidade: 2030, cvv: '123' })).body.id;
    await api().post(`/api/pedidos/${pedido.id}/pagamento`).set(cliente.auth).send({ metodo: 'CARTAO', cartaoToken: token });
    await esperarAte(async () => (await c.db.pagamento.findFirstOrThrow({ where: { pedidoId: pedido.id } })).status === 'RECUSADO');
    expect((await c.db.pedido.findUniqueOrThrow({ where: { id: pedido.id } })).status).toBe('AGUARDANDO_PAGAMENTO');
    const nova = await pagarComPix(amb, pedido.id, cliente.auth);
    expect(nova.status).toBe(201);
    expect((await c.db.pedido.findUniqueOrThrow({ where: { id: pedido.id } })).status).toBe('PAGO');
  });

  it('RNF11 — gateway fora do ar: 503, pedido continua "Aguardando pagamento" e fora da cozinha', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    c.sdkPix.foraDoAr = true;
    const r = await api().post(`/api/pedidos/${pedido.id}/pagamento`).set(cliente.auth).send({ metodo: 'PIX' });
    expect(r.status).toBe(503);
    expect(r.body.erro.mensagem).toContain('tente novamente');
    expect((await c.db.pedido.findUniqueOrThrow({ where: { id: pedido.id } })).status).toBe('AGUARDANDO_PAGAMENTO');
    expect(await fila()).toHaveLength(0);
  });

  it('webhook com assinatura falsa é recusado (401) e nada muda', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    const cob = await api().post(`/api/pedidos/${pedido.id}/pagamento`).set(cliente.auth).send({ metodo: 'PIX' });
    const corpo = JSON.stringify({ pix: [{ txid: cob.body.pagamento.referencia, valor: '17.00' }] });
    const r = await api().post('/api/pagamentos/webhook/pix').set('x-pix-signature', assinar('segredo-errado', corpo)).set('content-type', 'application/json').send(corpo);
    expect(r.status).toBe(401);
    expect((await c.db.pedido.findUniqueOrThrow({ where: { id: pedido.id } })).status).toBe('AGUARDANDO_PAGAMENTO');
  });

  it('webhook repetido é idempotente (não paga duas vezes)', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    const cob = await api().post(`/api/pedidos/${pedido.id}/pagamento`).set(cliente.auth).send({ metodo: 'PIX' });
    await c.sdkPix.simularPagamento(cob.body.pagamento.referencia);
    await c.sdkPix.simularPagamento(cob.body.pagamento.referencia);
    const pags = await c.db.pagamento.findMany({ where: { pedidoId: pedido.id } });
    expect(pags.filter((p) => p.status === 'CONFIRMADO')).toHaveLength(1);
  });

  it('RN07 — pagamento confirmado depois do cancelamento é estornado', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    const cob = await api().post(`/api/pedidos/${pedido.id}/pagamento`).set(cliente.auth).send({ metodo: 'PIX' });
    await api().post(`/api/pedidos/${pedido.id}/cancelamento`).set(cliente.auth);
    await c.sdkPix.simularPagamento(cob.body.pagamento.referencia); // cliente pagou atrasado
    const pag = await c.db.pagamento.findFirstOrThrow({ where: { pedidoId: pedido.id, referenciaGateway: cob.body.pagamento.referencia } });
    expect(pag.status).toBe('ESTORNADO');
    expect((await c.db.pedido.findUniqueOrThrow({ where: { id: pedido.id } })).status).toBe('CANCELADO');
  });

  it('cliente não paga pedido de outra pessoa', async () => {
    const { pedido } = await cenarioPedido(amb);
    const outro = await logarComo(c, 'CLIENTE');
    expect((await api().post(`/api/pedidos/${pedido.id}/pagamento`).set(outro.auth).send({ metodo: 'PIX' })).status).toBe(404);
  });
});
