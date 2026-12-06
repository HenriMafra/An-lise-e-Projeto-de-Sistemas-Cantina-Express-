import { beforeEach, describe, expect, it } from 'vitest';
import { cenarioPedido, criarAmbiente, criarTurno, limparBanco, logarComo } from '../helpers.js';

const amb = criarAmbiente();
const { api, c, relogio } = amb;

beforeEach(async () => {
  await limparBanco();
  relogio.definir(new Date('2026-12-07T13:00:00Z')); // segunda, 10:00
});

describe('RF04 — Escolher horário de retirada', () => {
  it('só oferece horários com 15 min de antecedência (RN06)', async () => {
    await criarTurno();
    const res = await api().get('/api/horarios-disponiveis');
    expect(res.body[0].inicio).toBe('2026-12-07T13:20:00.000Z'); // 10:20
  });

  it('horário lotado não aparece como opção (RN01)', async () => {
    const { horarios, criarPedido } = await cenarioPedido(amb, { capacidade: 2 });
    await criarPedido(); // 2º pedido no mesmo horário → lotou
    const depois = (await api().get('/api/horarios-disponiveis')).body as { inicio: string }[];
    expect(depois.map((h) => h.inicio)).not.toContain(horarios[0].inicio);
  });

  it('pedido em horário lotado é recusado mesmo que o cliente insista', async () => {
    const { criarPedido } = await cenarioPedido(amb, { capacidade: 1 });
    const res = await criarPedido();
    expect(res.status).toBe(409);
    expect(res.body.erro.mensagem).toContain('lotar');
  });

  it('concorrência: 10 clientes ao mesmo tempo numa janela com 3 vagas → exatamente 3 pedidos', async () => {
    const { criarPedido } = await cenarioPedido(amb, { capacidade: 4 }); // já existe 1 pedido
    const clientes = await Promise.all(Array.from({ length: 10 }, () => logarComo(c, 'CLIENTE')));
    const respostas = await Promise.all(clientes.map((cl) => criarPedido(cl.auth)));
    expect(respostas.filter((r) => r.status === 201)).toHaveLength(3);
    expect(await c.db.pedido.count()).toBe(4);
  });

  it('cancelar libera a vaga (RN06)', async () => {
    const { pedido, cliente, horarios } = await cenarioPedido(amb, { capacidade: 1 });
    expect((await api().get('/api/horarios-disponiveis')).body.map((h: { inicio: string }) => h.inicio)).not.toContain(horarios[0].inicio);
    await api().post(`/api/pedidos/${pedido.id}/cancelamento`).set(cliente.auth);
    expect((await api().get('/api/horarios-disponiveis')).body.map((h: { inicio: string }) => h.inicio)).toContain(horarios[0].inicio);
  });
});

describe('RF15 — Configurar turnos e capacidade', () => {
  it('admin altera a capacidade; vale para novos pedidos sem mexer nos já feitos', async () => {
    const { pedido } = await cenarioPedido(amb, { capacidade: 20 });
    const { auth } = await logarComo(c, 'ADMIN');
    const turno = (await api().get('/api/turnos').set(auth)).body[0];
    const res = await api().put(`/api/turnos/${turno.id}`).set(auth).send({ capacidadePorJanela: 1 });
    expect(res.status).toBe(200);
    const antigo = await c.db.pedido.findUniqueOrThrow({ where: { id: pedido.id } });
    expect(antigo.status).toBe('AGUARDANDO_PAGAMENTO');
    const disp = (await api().get('/api/horarios-disponiveis')).body as { inicio: string; capacidade: number }[];
    expect(disp.every((h) => h.capacidade === 1)).toBe(true);
  });

  it('fim antes do início → 400; cliente não acessa turnos → 403', async () => {
    const admin = await logarComo(c, 'ADMIN');
    expect((await api().post('/api/turnos').set(admin.auth).send({ nome: 'X', inicio: '12:00', fim: '11:00', capacidadePorJanela: 5, diasSemana: [1] })).status).toBe(400);
    const cliente = await logarComo(c, 'CLIENTE');
    expect((await api().get('/api/turnos').set(cliente.auth)).status).toBe(403);
  });
});
