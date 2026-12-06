/**
 * PADRÃO DECORATOR — adicionais pagos "embrulham" o item e somam ao preço (RF03).
 *
 * Com herança precisaríamos de uma classe para cada combinação (XBurgerComOvo,
 * XBurgerComOvoEBacon...). Com o Decorator as combinações são montadas em tempo
 * de execução:
 *
 *   new Adicional(new Adicional(new ItemBase('X-Burger', 1500), 'Queijo extra', 300), 'Ovo', 200)
 *   → descricao(): "X-Burger + Queijo extra + Ovo"   precoCentavos(): 2000
 */
export interface ItemCardapio {
  descricao(): string;
  precoCentavos(): number;
}

/** Componente concreto: o produto sem nenhum adicional. */
export class ItemBase implements ItemCardapio {
  constructor(
    private readonly nome: string,
    private readonly preco: number,
  ) {}
  descricao() {
    return this.nome;
  }
  precoCentavos() {
    return this.preco;
  }
}

/** Decorator abstrato: tem a mesma interface do item e guarda o item embrulhado. */
export abstract class AdicionalDecorator implements ItemCardapio {
  constructor(protected readonly item: ItemCardapio) {}
  abstract descricao(): string;
  abstract precoCentavos(): number;
}

/**
 * Decorator concreto. Os adicionais são cadastrados pelo administrador (RF11), então
 * em vez de uma classe fixa por adicional (QueijoExtra, Ovo) usamos um decorator
 * parametrizado pelo nome e preço vindos do banco. O padrão é o mesmo.
 */
export class Adicional extends AdicionalDecorator {
  constructor(
    item: ItemCardapio,
    private readonly nome: string,
    private readonly preco: number,
  ) {
    super(item);
  }
  descricao() {
    return `${this.item.descricao()} + ${this.nome}`;
  }
  precoCentavos() {
    return this.item.precoCentavos() + this.preco;
  }
}

/** Exemplos clássicos do livro, usados nos testes e na apresentação. */
export class QueijoExtra extends AdicionalDecorator {
  descricao() {
    return `${this.item.descricao()} + Queijo extra`;
  }
  precoCentavos() {
    return this.item.precoCentavos() + 300;
  }
}
export class Ovo extends AdicionalDecorator {
  descricao() {
    return `${this.item.descricao()} + Ovo`;
  }
  precoCentavos() {
    return this.item.precoCentavos() + 200;
  }
}
