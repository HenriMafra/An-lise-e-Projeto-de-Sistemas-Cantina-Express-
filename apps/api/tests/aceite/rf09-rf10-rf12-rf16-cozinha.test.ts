import { beforeEach, describe, expect, it } from 'vitest';
import { cenarioPedido, criarAmbiente, limparBanco, logarComo, pagarComPix } from '../helpers.js';

const amb = criarAmbiente();
const { api, c, relogio } = amb;

beforeEach(async () => {
  await limparBanco();
  relogio.definir(new Date('2026-12-07T13:00:00Z'));
});

describe('RF09 — Fila da cozinha', () => {
  it('mostra só pedidos pagos, em ordem de horário de retirada, sem o código de retirada', async () => {
    const { pedido, cliente, horarios, produto } = await cenarioPedido(amb);
    // segundo pedido, para um horário MAIS CEDO? não existe; criamos um mais tarde e pagamos primeiro
    const tarde = await api().post('/api/pedidos').set(cliente.auth).send({ itens: [{ produtoId: produto.id, quantidade: 1 }], retiradaEm: horarios[3].inicio });
    await pagarComPix(amb, tarde.body.id, cliente.auth);
    await pagarComPix(amb, pedido.id, cliente.auth);
    const { auth } = await logarComo(c, 'ATENDENTE');
    const fila = (await api().get('/api/cozinha/fila').set(auth)).body;
    expect(fila.map((p: { id: string }) => p.id)).toEqual([pedido.id, tarde.body.id]);
    expect(fila[0]).not.toHaveProperty('codigoRetirada');
  });

  it('o pedido pago gera evento de tempo real para a cozinha e para o cliente', async () => {
    const recebidos: string[] = [];
    c.eventos.on('pedido.status_alterado', (e) => void recebidos.push(e.para));
    const { pedido, cliente } = await cenarioPedido(amb);
    await pagarComPix(amb, pedido.id, cliente.auth);
    expect(recebidos).toContain('PAGO');
  });

  it('cliente não acessa a fila (403)', async () => {
    const { auth } = await logarComo(c, 'CLIENTE');
    expect((await api().get('/api/cozinha/fila').set(auth)).status).toBe(403);
  });
});

describe('RF10 — Retirada pelo código de 4 dígitos', () => {
  it('código errado não marca como retirado; código certo marca', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    await pagarComPix(amb, pedido.id, cliente.auth);
    const { auth } = await logarComo(c, 'ATENDENTE');
    await api().patch(`/api/cozinha/pedidos/${pedido.id}/status`).set(auth).send({ status: 'EM_PREPARO' });
    await api().patch(`/api/cozinha/pedidos/${pedido.id}/status`).set(auth).send({ status: 'PRONTO' });

    const errado = pedido.codigoRetirada === '1234' ? '4321' : '1234';
    expect((await api().post(`/api/cozinha/pedidos/${pedido.id}/retirada`).set(auth).send({ codigo: errado })).status).toBe(422);
    expect((await api().post(`/api/cozinha/pedidos/${pedido.id}/retirada`).set(auth).send({ codigo: pedido.codigoRetirada })).status).toBe(204);
    expect((await c.db.pedido.findUniqueOrThrow({ where: { id: pedido.id } })).status).toBe('RETIRADO');
  });

  it('não pula etapas: pedido pago não pode ser marcado como pronto direto', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    await pagarComPix(amb, pedido.id, cliente.auth);
    const { auth } = await logarComo(c, 'ATENDENTE');
    expect((await api().patch(`/api/cozinha/pedidos/${pedido.id}/status`).set(auth).send({ status: 'PRONTO' })).status).toBe(409);
  });

  it('não há dois pedidos em aberto com o mesmo código (índice único parcial no banco)', async () => {
    const { pedido, criarPedido } = await cenarioPedido(amb);
    await expect(
      c.db.pedido.update({ where: { id: (await criarPedido()).body.id }, data: { codigoRetirada: pedido.codigoRetirada } }),
    ).rejects.toThrow();
  });
});

describe('RF12 — Esgotado cancela cobranças em aberto', () => {
  it('pedido aguardando pagamento com o produto é cancelado; pedido já pago não é afetado', async () => {
    const { pedido, cliente, criarPedido, produto } = await cenarioPedido(amb);
    const pago = (await criarPedido()).body;
    await pagarComPix(amb, pago.id, cliente.auth);
    const { auth } = await logarComo(c, 'ATENDENTE');
    await api().patch(`/api/produtos/${produto.id}/esgotado`).set(auth).send({ esgotado: true });
    await c.eventos.aguardar();
    expect((await c.db.pedido.findUniqueOrThrow({ where: { id: pedido.id } })).status).toBe('CANCELADO');
    expect((await c.db.pedido.findUniqueOrThrow({ where: { id: pago.id } })).status).toBe('PAGO');
  });
});

describe('RF16 — Cantina cancela pedido que não pode atender', () => {
  it('exige motivo, estorna integralmente e o cliente vê o motivo', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    await pagarComPix(amb, pedido.id, cliente.auth);
    const { auth } = await logarComo(c, 'ATENDENTE');
    expect((await api().post(`/api/cozinha/pedidos/${pedido.id}/cancelamento`).set(auth).send({ motivo: '' })).status).toBe(400);
    expect((await api().post(`/api/cozinha/pedidos/${pedido.id}/cancelamento`).set(auth).send({ motivo: 'Acabou o pão' })).status).toBe(204);
    const visto = (await api().get(`/api/pedidos/${pedido.id}`).set(cliente.auth)).body;
    expect(visto.status).toBe('CANCELADO');
    expect(visto.motivoCancelamento).toBe('Acabou o pão');
    expect(visto.estornado).toBe(true);
  });
});
