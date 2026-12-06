import { beforeEach, describe, expect, it } from 'vitest';
import { cenarioPedido, criarAmbiente, limparBanco, logarComo, pagarComPix } from '../helpers.js';
import { iniciarAgendador, tarefas } from '../../src/jobs/Agendador.js';

const amb = criarAmbiente();
const { api, c, relogio } = amb;

beforeEach(async () => {
  await limparBanco();
  relogio.definir(new Date('2026-12-07T13:00:00Z'));
  c.sdkPix.foraDoAr = false;
});

describe('RF08 — Cliente cancela antes do preparo', () => {
  it('pedido aguardando pagamento é cancelado sem estorno', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    const r = await api().post(`/api/pedidos/${pedido.id}/cancelamento`).set(cliente.auth);
    expect(r.body.status).toBe('CANCELADO');
  });

  it('pedido pago é cancelado com estorno integral', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    await pagarComPix(amb, pedido.id, cliente.auth);
    const r = await api().post(`/api/pedidos/${pedido.id}/cancelamento`).set(cliente.auth);
    expect(r.body.status).toBe('CANCELADO');
    expect(r.body.estornado).toBe(true);
  });

  it('cenário de aceite: pedido "Em preparo" não mostra a opção de cancelar e a API recusa', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    await pagarComPix(amb, pedido.id, cliente.auth);
    const atendente = await logarComo(c, 'ATENDENTE');
    await api().patch(`/api/cozinha/pedidos/${pedido.id}/status`).set(atendente.auth).send({ status: 'EM_PREPARO' });
    const detalhes = await api().get(`/api/pedidos/${pedido.id}`).set(cliente.auth);
    expect(detalhes.body.podeCancelar).toBe(false);
    expect((await api().post(`/api/pedidos/${pedido.id}/cancelamento`).set(cliente.auth)).status).toBe(422);
  });

  it('estorno com gateway fora do ar é refeito depois pelo agendador', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    await pagarComPix(amb, pedido.id, cliente.auth);
    c.sdkPix.foraDoAr = true;
    vi_silenciar();
    await api().post(`/api/pedidos/${pedido.id}/cancelamento`).set(cliente.auth);
    expect((await c.db.pagamento.findFirstOrThrow({ where: { pedidoId: pedido.id } })).status).toBe('CONFIRMADO');
    c.sdkPix.foraDoAr = false;
    for (const t of tarefas(c)) await t();
    expect((await c.db.pagamento.findFirstOrThrow({ where: { pedidoId: pedido.id } })).status).toBe('ESTORNADO');
  });
});

describe('RN02 — Pedido não pago em 10 minutos é cancelado automaticamente', () => {
  it('o agendador cancela após 10 min e libera a vaga', async () => {
    const { pedido } = await cenarioPedido(amb);
    relogio.avancarMinutos(9);
    await c.pedidos.expirarNaoPagos();
    expect((await c.db.pedido.findUniqueOrThrow({ where: { id: pedido.id } })).status).toBe('AGUARDANDO_PAGAMENTO');
    relogio.avancarMinutos(2);
    const parar = iniciarAgendador(c, 60_000);
    await new Promise((r) => setTimeout(r, 300));
    parar();
    const p = await c.db.pedido.findUniqueOrThrow({ where: { id: pedido.id } });
    expect(p.status).toBe('CANCELADO');
    expect(p.motivoCancelamento).toContain('10 minutos');
  });

  it('depois do prazo não é possível gerar cobrança', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    relogio.avancarMinutos(11);
    expect((await api().post(`/api/pedidos/${pedido.id}/pagamento`).set(cliente.auth).send({ metodo: 'PIX' })).status).toBe(422);
  });
});

function vi_silenciar() {
  const original = console.warn;
  console.warn = () => {};
  setTimeout(() => (console.warn = original), 500);
}
