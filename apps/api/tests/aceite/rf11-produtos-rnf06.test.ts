import { beforeEach, describe, expect, it } from 'vitest';
import { criarAmbiente, limparBanco, logarComo } from '../helpers.js';

const { api, c } = criarAmbiente();

beforeEach(limparBanco);

describe('RF11 + RNF06 — Gestão de produtos só pelo administrador', () => {
  it('cenário de aceite: cliente chama POST /api/produtos → 403 e nada é gravado', async () => {
    const { auth } = await logarComo(c, 'CLIENTE');
    const res = await api().post('/api/produtos').set(auth).send({ nome: 'Hack', precoCentavos: 1 });
    expect(res.status).toBe(403);
    expect(await c.db.produto.count()).toBe(0);
  });

  it('atendente também recebe 403 ao criar produto', async () => {
    const { auth } = await logarComo(c, 'ATENDENTE');
    expect((await api().post('/api/produtos').set(auth).send({ nome: 'X', precoCentavos: 100 })).status).toBe(403);
  });

  it('sem login → 401', async () => {
    expect((await api().post('/api/produtos').send({ nome: 'X', precoCentavos: 100 })).status).toBe(401);
  });

  it('admin cadastra adicional e produto, edita o preço e desativa', async () => {
    const { auth } = await logarComo(c, 'ADMIN');
    const adicional = await api().post('/api/adicionais').set(auth).send({ nome: 'Ovo', precoCentavos: 200 });
    expect(adicional.status).toBe(201);

    const criado = await api()
      .post('/api/produtos')
      .set(auth)
      .send({ nome: 'X-Egg', precoCentavos: 1600, categoria: 'Lanches', adicionais: [adicional.body.id] });
    expect(criado.status).toBe(201);

    const editado = await api().put(`/api/produtos/${criado.body.id}`).set(auth).send({ precoCentavos: 1700 });
    expect(editado.body.precoCentavos).toBe(1700);

    expect((await api().delete(`/api/produtos/${criado.body.id}`).set(auth)).status).toBe(204);
    c.cardapio.invalidar();
    const cardapio = await api().get('/api/cardapio');
    expect(cardapio.body.categorias).toHaveLength(0);
  });

  it('valida a entrada: preço negativo → 400', async () => {
    const { auth } = await logarComo(c, 'ADMIN');
    const res = await api().post('/api/produtos').set(auth).send({ nome: 'Lanche', precoCentavos: -5 });
    expect(res.status).toBe(400);
    expect(res.body.erro.detalhes[0].campo).toBe('precoCentavos');
  });
});
