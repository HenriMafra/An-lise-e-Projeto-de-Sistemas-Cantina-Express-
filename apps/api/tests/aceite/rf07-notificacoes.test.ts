import { beforeEach, describe, expect, it } from 'vitest';
import { cenarioPedido, criarAmbiente, limparBanco, logarComo, pagarComPix } from '../helpers.js';
import type { Mensagem } from '../../src/notifications/Notificador.js';

const amb = criarAmbiente();
const { api, c, mailer, relogio } = amb;
const pushes: { usuarioId: string; m: Mensagem }[] = [];
const conectados = new Set<string>();
c.ligarPush({ estaConectado: async (id) => conectados.has(id), enviar: (usuarioId, m) => void pushes.push({ usuarioId, m }) });

async function pedidoPronto() {
  const cen = await cenarioPedido(amb);
  await pagarComPix(amb, cen.pedido.id, cen.cliente.auth);
  const { auth } = await logarComo(c, 'ATENDENTE');
  await api().patch(`/api/cozinha/pedidos/${cen.pedido.id}/status`).set(auth).send({ status: 'EM_PREPARO' });
  mailer.enviados.length = 0;
  await api().patch(`/api/cozinha/pedidos/${cen.pedido.id}/status`).set(auth).send({ status: 'PRONTO' });
  await c.eventos.aguardar();
  return cen;
}

beforeEach(async () => {
  await limparBanco();
  relogio.definir(new Date('2026-12-07T13:00:00Z'));
  mailer.enviados.length = 0;
  pushes.length = 0;
  conectados.clear();
});

describe('RF07 — Notificação quando o pedido fica pronto', () => {
  it('canal e-mail (padrão): ao marcar "Pronto" o cliente recebe e-mail', async () => {
    const { cliente } = await pedidoPronto();
    expect(mailer.enviados).toHaveLength(1);
    expect(mailer.enviados[0].para).toBe(cliente.usuario.email);
    expect(mailer.enviados[0].assunto).toContain('pronto');
  });

  it('canal push com o site aberto: recebe push e não e-mail', async () => {
    const cen = await cenarioPedido(amb);
    await api().patch('/api/conta/preferencias').set(cen.cliente.auth).send({ canalNotificacao: 'PUSH' });
    conectados.add(cen.cliente.usuario.id);
    await pagarComPix(amb, cen.pedido.id, cen.cliente.auth);
    const { auth } = await logarComo(c, 'ATENDENTE');
    await api().patch(`/api/cozinha/pedidos/${cen.pedido.id}/status`).set(auth).send({ status: 'EM_PREPARO' });
    mailer.enviados.length = 0;
    await api().patch(`/api/cozinha/pedidos/${cen.pedido.id}/status`).set(auth).send({ status: 'PRONTO' });
    await c.eventos.aguardar();
    expect(pushes).toHaveLength(1);
    expect(mailer.enviados).toHaveLength(0);
  });

  it('canal push sem push disponível (site fechado): vai por e-mail', async () => {
    const cen = await cenarioPedido(amb);
    await api().patch('/api/conta/preferencias').set(cen.cliente.auth).send({ canalNotificacao: 'PUSH' });
    await pagarComPix(amb, cen.pedido.id, cen.cliente.auth);
    const { auth } = await logarComo(c, 'ATENDENTE');
    await api().patch(`/api/cozinha/pedidos/${cen.pedido.id}/status`).set(auth).send({ status: 'EM_PREPARO' });
    mailer.enviados.length = 0;
    await api().patch(`/api/cozinha/pedidos/${cen.pedido.id}/status`).set(auth).send({ status: 'PRONTO' });
    await c.eventos.aguardar();
    expect(pushes).toHaveLength(0);
    expect(mailer.enviados).toHaveLength(1);
  });

  it('RF16: cancelamento pela cantina avisa o cliente com o motivo', async () => {
    const cen = await cenarioPedido(amb);
    await pagarComPix(amb, cen.pedido.id, cen.cliente.auth);
    const { auth } = await logarComo(c, 'ATENDENTE');
    mailer.enviados.length = 0;
    await api().post(`/api/cozinha/pedidos/${cen.pedido.id}/cancelamento`).set(auth).send({ motivo: 'Acabou o gás' });
    await c.eventos.aguardar();
    expect(mailer.enviados[0].texto).toContain('Acabou o gás');
  });
});

describe('RN04 — Pronto e não retirado até o fim do turno', () => {
  it('vira "Não retirado" sem estorno', async () => {
    const { pedido } = await pedidoPronto();
    relogio.definir(new Date('2026-12-07T14:59:00Z')); // 11:59 — turno ainda aberto
    expect(await c.pedidos.marcarNaoRetirados()).toBe(0);
    relogio.definir(new Date('2026-12-07T15:00:00Z')); // 12:00 — fim do turno da manhã
    expect(await c.pedidos.marcarNaoRetirados()).toBe(1);
    expect((await c.db.pedido.findUniqueOrThrow({ where: { id: pedido.id } })).status).toBe('NAO_RETIRADO');
    expect(await c.db.pagamento.count({ where: { pedidoId: pedido.id, status: 'ESTORNADO' } })).toBe(0);
  });
});
