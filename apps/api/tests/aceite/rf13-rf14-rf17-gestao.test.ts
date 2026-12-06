import { beforeEach, describe, expect, it } from 'vitest';
import { cenarioPedido, criarAmbiente, limparBanco, logarComo, pagarComPix } from '../helpers.js';

const amb = criarAmbiente();
const { api, c, relogio } = amb;

beforeEach(async () => {
  await limparBanco();
  relogio.definir(new Date('2026-12-07T13:00:00Z'));
});

describe('RF13 — Relatório de vendas', () => {
  it('o total bate com a soma dos pagamentos NÃO estornados do período', async () => {
    const { pedido, cliente, criarPedido } = await cenarioPedido(amb);
    await pagarComPix(amb, pedido.id, cliente.auth); // 17,00 — conta
    const outro = (await criarPedido()).body;
    await pagarComPix(amb, outro.id, cliente.auth); // 17,00 — será estornado
    await api().post(`/api/pedidos/${outro.id}/cancelamento`).set(cliente.auth);
    await criarPedido(); // não pago — não conta

    const { auth } = await logarComo(c, 'ADMIN');
    const r = await api().get('/api/relatorios/vendas?de=2026-12-01&ate=2026-12-31').set(auth);
    expect(r.status).toBe(200);
    const somaPagamentos = await c.db.pagamento.aggregate({ _sum: { valorCentavos: true }, where: { status: 'CONFIRMADO' } });
    expect(r.body.totalCentavos).toBe(1700);
    expect(r.body.totalCentavos).toBe(somaPagamentos._sum.valorCentavos);
    expect(r.body.porProduto[0]).toMatchObject({ produto: 'X-Burger', quantidade: 1, totalCentavos: 1700 });
  });

  it('exporta CSV e PDF', async () => {
    const { auth } = await logarComo(c, 'ADMIN');
    const csv = await api().get('/api/relatorios/vendas?de=2026-12-01&ate=2026-12-31&formato=csv').set(auth);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('Produto;Quantidade;Total');
    const pdf = await api().get('/api/relatorios/vendas?de=2026-12-01&ate=2026-12-31&formato=pdf').set(auth).buffer(true).parse((res, cb) => {
      const partes: Buffer[] = [];
      res.on('data', (b: Buffer) => partes.push(b));
      res.on('end', () => cb(null, Buffer.concat(partes)));
    });
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });

  it('atendente não acessa relatório (403)', async () => {
    const { auth } = await logarComo(c, 'ATENDENTE');
    expect((await api().get('/api/relatorios/vendas?de=2026-12-01&ate=2026-12-31').set(auth)).status).toBe(403);
  });
});

describe('RF14 — Histórico e repetir pedido', () => {
  it('repetir usa os preços atuais e retira o que não está mais disponível', async () => {
    const { pedido, cliente, produto, adicionais } = await cenarioPedido(amb);
    await c.db.produto.update({ where: { id: produto.id }, data: { precoCentavos: 1600 } }); // preço subiu
    await c.db.adicional.update({ where: { id: adicionais[0].id }, data: { ativo: false } }); // ovo saiu
    const historico = await api().get('/api/pedidos/meus').set(cliente.auth);
    expect(historico.body).toHaveLength(1);
    const r = await api().get(`/api/pedidos/${pedido.id}/repetir`).set(cliente.auth);
    expect(r.body.itens[0]).toMatchObject({ produtoId: produto.id, precoUnitarioCentavos: 1600, adicionais: [] });
    expect(r.body.avisos[0]).toContain('adicionais');
  });

  it('produto esgotado fica fora do carrinho repetido', async () => {
    const { pedido, cliente, produto } = await cenarioPedido(amb);
    await c.db.produto.update({ where: { id: produto.id }, data: { esgotado: true } });
    const r = await api().get(`/api/pedidos/${pedido.id}/repetir`).set(cliente.auth);
    expect(r.body.itens).toHaveLength(0);
    expect(r.body.avisos).toHaveLength(1);
  });
});

describe('RF17 — Contas de funcionários', () => {
  it('admin cria funcionário sem e-mail institucional; ele entra sem confirmar e-mail', async () => {
    const { auth } = await logarComo(c, 'ADMIN');
    const r = await api().post('/api/funcionarios').set(auth).send({ nome: 'Joana', email: 'joana@gmail.com', senha: 'senha12345', perfil: 'ATENDENTE' });
    expect(r.status).toBe(201);
    expect((await api().post('/api/auth/login').send({ email: 'joana@gmail.com', senha: 'senha12345' })).status).toBe(200);
  });

  it('conta desativada não entra — nem com um token ainda válido', async () => {
    const admin = await logarComo(c, 'ADMIN');
    const func = await logarComo(c, 'ATENDENTE');
    expect((await api().get('/api/cozinha/fila').set(func.auth)).status).toBe(200);
    await api().patch(`/api/funcionarios/${func.usuario.id}`).set(admin.auth).send({ ativo: false });
    expect((await api().get('/api/cozinha/fila').set(func.auth)).status).toBe(401);
    expect((await api().post('/api/auth/login').send({ email: func.usuario.email, senha: 'senha12345' })).status).toBe(401);
  });

  it('admin não pode desativar a si mesmo; atendente não cria funcionários', async () => {
    const admin = await logarComo(c, 'ADMIN');
    expect((await api().patch(`/api/funcionarios/${admin.usuario.id}`).set(admin.auth).send({ ativo: false })).status).toBe(422);
    const func = await logarComo(c, 'ATENDENTE');
    expect((await api().post('/api/funcionarios').set(func.auth).send({ nome: 'X', email: 'x@x.com', senha: 'senha12345', perfil: 'ADMIN' })).status).toBe(403);
  });
});
