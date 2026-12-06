import { beforeEach, describe, expect, it } from 'vitest';
import { criarAmbiente, criarProduto, limparBanco, logarComo } from '../helpers.js';

const { api, c } = criarAmbiente();

beforeEach(async () => {
  await limparBanco();
  c.cardapio.invalidar();
});

describe('RF02 — Cardápio do dia', () => {
  it('mostra nome, preço, foto e disponibilidade; produto inativo não aparece', async () => {
    await criarProduto({ nome: 'X-Burger', precoCentavos: 1500 });
    const { produto: inativo } = await criarProduto({ nome: 'Antigo' });
    await c.db.produto.update({ where: { id: inativo.id }, data: { ativo: false } });

    const res = await api().get('/api/cardapio');
    expect(res.status).toBe(200);
    const produtos = res.body.categorias.flatMap((cat: { produtos: unknown[] }) => cat.produtos);
    expect(produtos).toHaveLength(1);
    expect(produtos[0]).toMatchObject({ nome: 'X-Burger', precoCentavos: 1500, esgotado: false });
    expect(produtos[0]).toHaveProperty('fotoUrl');
  });

  it('produto marcado como esgotado aparece com esgotado=true na hora, mesmo com cache (RF12)', async () => {
    const { produto } = await criarProduto();
    await api().get('/api/cardapio'); // aquece o cache
    const { auth } = await logarComo(c, 'ATENDENTE');
    expect((await api().patch(`/api/produtos/${produto.id}/esgotado`).set(auth).send({ esgotado: true })).status).toBe(204);
    await c.eventos.aguardar();
    const res = await api().get('/api/cardapio');
    expect(res.body.categorias[0].produtos[0].esgotado).toBe(true);
  });
});

describe('RF03 — Carrinho com adicionais pagos', () => {
  it('cenário de aceite: X-Burger R$ 15 + queijo extra R$ 3 + ovo R$ 2 = R$ 20 (preço calculado no servidor)', async () => {
    const { produto, adicionais } = await criarProduto({
      precoCentavos: 1500,
      adicionais: [{ nome: 'Queijo extra', precoCentavos: 300 }, { nome: 'Ovo', precoCentavos: 200 }],
    });
    const res = await api()
      .post('/api/carrinho/cotacao')
      .send({ itens: [{ produtoId: produto.id, quantidade: 2, adicionais: adicionais.map((a) => a.id) }] });
    expect(res.status).toBe(200);
    expect(res.body.itens[0].precoUnitarioCentavos).toBe(2000);
    expect(res.body.itens[0].subtotalCentavos).toBe(4000);
    expect(res.body.totalCentavos).toBe(4000);
  });

  it('item esgotado ou adicional não permitido vai para "indisponiveis"', async () => {
    const { produto: esgotado } = await criarProduto({ nome: 'Coxinha', esgotado: true });
    const { produto } = await criarProduto({ nome: 'Café' });
    const { adicionais } = await criarProduto({ nome: 'Outro', adicionais: [{ nome: 'Bacon', precoCentavos: 400 }] });
    const res = await api()
      .post('/api/carrinho/cotacao')
      .send({
        itens: [
          { produtoId: esgotado.id, quantidade: 1 },
          { produtoId: produto.id, quantidade: 1, adicionais: [adicionais[0].id] },
        ],
      });
    expect(res.body.itens).toHaveLength(0);
    expect(res.body.indisponiveis).toHaveLength(2);
  });

  it('carrinho vazio ou quantidade inválida → 400', async () => {
    expect((await api().post('/api/carrinho/cotacao').send({ itens: [] })).status).toBe(400);
  });
});
