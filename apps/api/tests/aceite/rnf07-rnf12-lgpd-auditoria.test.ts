import { beforeEach, describe, expect, it } from 'vitest';
import { cenarioPedido, criarAmbiente, limparBanco, logarComo, pagarComPix } from '../helpers.js';

const amb = criarAmbiente();
const { api, c, relogio } = amb;

beforeEach(async () => {
  await limparBanco();
  relogio.definir(new Date('2026-12-07T13:00:00Z'));
});

describe('RNF07 — LGPD', () => {
  it('o titular exporta os próprios dados (sem o hash da senha)', async () => {
    const { cliente } = await cenarioPedido(amb);
    const r = await api().get('/api/conta/dados').set(cliente.auth);
    expect(r.body.email).toBe(cliente.usuario.email);
    expect(r.body.pedidos).toHaveLength(1);
    expect(r.body).not.toHaveProperty('senhaHash');
  });

  it('exclusão da conta anonimiza os dados e mantém os pedidos para o relatório', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    await pagarComPix(amb, pedido.id, cliente.auth);
    expect((await api().delete('/api/conta').set(cliente.auth)).status).toBe(422); // pedido em andamento
    await api().post(`/api/pedidos/${pedido.id}/cancelamento`).set(cliente.auth);

    expect((await api().delete('/api/conta').set(cliente.auth)).status).toBe(204);
    const u = await c.db.usuario.findUniqueOrThrow({ where: { id: cliente.usuario.id } });
    expect(u.nome).toBe('Usuário removido');
    expect(u.email).not.toContain(cliente.usuario.email.split('@')[0]);
    expect(u.ativo).toBe(false);
    expect(await c.db.pedido.count({ where: { usuarioId: u.id } })).toBe(1);
    expect((await api().post('/api/auth/login').send({ email: cliente.usuario.email, senha: 'senha12345' })).status).toBe(401);
  });

  it('nenhum dado de cartão é guardado (só a referência do gateway)', async () => {
    const { pedido, cliente } = await cenarioPedido(amb);
    const token = (await api().post('/api/sandbox/cartao/tokens').send({ numero: '4111111111111111', mesValidade: 12, anoValidade: 2030, cvv: '123' })).body.id;
    await api().post(`/api/pedidos/${pedido.id}/pagamento`).set(cliente.auth).send({ metodo: 'CARTAO', cartaoToken: token });
    const dump = JSON.stringify(await c.db.$queryRawUnsafe('SELECT * FROM pagamento'));
    expect(dump).not.toContain('4111111111111111');
    expect(dump).not.toContain(token);
  });
});

describe('RNF12 — Auditoria', () => {
  it('registra cada mudança de status (com usuário ou sistema) e cada mudança de preço', async () => {
    const { pedido, cliente, produto } = await cenarioPedido(amb);
    await pagarComPix(amb, pedido.id, cliente.auth);
    const admin = await logarComo(c, 'ADMIN');
    await api().put(`/api/produtos/${produto.id}`).set(admin.auth).send({ precoCentavos: 1800 });
    await c.eventos.aguardar();

    const logs = (await api().get(`/api/auditoria?entidade=pedido&entidadeId=${pedido.id}`).set(admin.auth)).body;
    expect(logs.map((l: { detalhes: { para: string } }) => l.detalhes.para).sort()).toEqual(['AGUARDANDO_PAGAMENTO', 'PAGO']);
    const pago = logs.find((l: { detalhes: { para: string } }) => l.detalhes.para === 'PAGO');
    expect(pago.usuarioId).toBeNull(); // confirmado pelo sistema (webhook)

    const preco = (await api().get(`/api/auditoria?entidade=produto&entidadeId=${produto.id}`).set(admin.auth)).body[0];
    expect(preco).toMatchObject({ acao: 'PRODUTO_PRECO', usuarioId: admin.usuario.id, detalhes: { de: 1500, para: 1800 } });
    expect(preco.dataHora).toBeTruthy();
  });
});
