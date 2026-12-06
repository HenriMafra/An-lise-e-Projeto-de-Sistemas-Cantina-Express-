import { describe, expect, it } from 'vitest';
import { Adicional, ItemBase, Ovo, QueijoExtra } from '../../src/menu/ItemCardapio.js';
import { CalculadoraPreco } from '../../src/services/CalculadoraPreco.js';

describe('Decorator de adicionais (RF03)', () => {
  it('cenário de aceite: X-Burger R$ 15 + queijo extra R$ 3 + ovo R$ 2 = R$ 20', () => {
    const item = new Ovo(new QueijoExtra(new ItemBase('X-Burger', 1500)));
    expect(item.precoCentavos()).toBe(2000);
    expect(item.descricao()).toBe('X-Burger + Queijo extra + Ovo');
  });

  it('decorator parametrizado (adicionais cadastrados no banco) combina em qualquer ordem', () => {
    const item = new Adicional(new Adicional(new ItemBase('Misto', 900), 'Ovo', 200), 'Bacon', 400);
    expect(item.precoCentavos()).toBe(1500);
    expect(item.descricao()).toBe('Misto + Ovo + Bacon');
  });

  it('item sem adicional custa o preço base', () => {
    expect(CalculadoraPreco.montarItem('Café', 500, []).precoCentavos()).toBe(500);
  });

  it('o mesmo adicional pode ser aplicado mais de uma vez', () => {
    const item = new QueijoExtra(new QueijoExtra(new ItemBase('X', 1000)));
    expect(item.precoCentavos()).toBe(1600);
  });
});
