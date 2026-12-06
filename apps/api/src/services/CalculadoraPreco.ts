import type { Db } from '../database/Database.js';
import { Adicional, ItemBase, type ItemCardapio } from '../menu/ItemCardapio.js';
import { ErroValidacao } from '../shared/erros.js';

export interface ItemSolicitado {
  produtoId: string;
  quantidade: number;
  adicionais: string[];
}

export interface ItemCotado {
  produtoId: string;
  nome: string;
  descricao: string;
  quantidade: number;
  precoBaseCentavos: number;
  adicionais: { id: string; nome: string; precoCentavos: number }[];
  precoUnitarioCentavos: number;
  subtotalCentavos: number;
}

export interface Cotacao {
  itens: ItemCotado[];
  indisponiveis: { produtoId: string; motivo: string }[];
  totalCentavos: number;
}

/**
 * SRP: a única responsabilidade desta classe é calcular preço.
 * O preço SEMPRE é calculado no servidor, com os valores atuais do banco: o cliente
 * nunca envia preço (senão poderia mandar "R$ 0,01").
 */
export class CalculadoraPreco {
  constructor(private readonly db: Db) {}

  /** Monta a cadeia de decorators para um item. */
  static montarItem(nome: string, precoBase: number, adicionais: { nome: string; precoCentavos: number }[]): ItemCardapio {
    return adicionais.reduce<ItemCardapio>((item, a) => new Adicional(item, a.nome, a.precoCentavos), new ItemBase(nome, precoBase));
  }

  /**
   * Cota os itens. Itens com produto inativo/esgotado ou adicional não permitido
   * vão para "indisponiveis" (o front tira do carrinho — RF12, RF14).
   */
  async cotar(itens: ItemSolicitado[]): Promise<Cotacao> {
    const ids = [...new Set(itens.map((i) => i.produtoId))];
    const produtos = await this.db.produto.findMany({
      where: { id: { in: ids } },
      include: { adicionais: { include: { adicional: true } } },
    });
    const porId = new Map(produtos.map((p) => [p.id, p]));

    const cotados: ItemCotado[] = [];
    const indisponiveis: Cotacao['indisponiveis'] = [];

    for (const item of itens) {
      if (!Number.isInteger(item.quantidade) || item.quantidade < 1 || item.quantidade > 20) {
        throw new ErroValidacao('Quantidade deve ser um inteiro entre 1 e 20');
      }
      const produto = porId.get(item.produtoId);
      if (!produto || !produto.ativo) {
        indisponiveis.push({ produtoId: item.produtoId, motivo: 'Produto indisponível' });
        continue;
      }
      if (produto.esgotado) {
        indisponiveis.push({ produtoId: item.produtoId, motivo: `${produto.nome} esgotou` });
        continue;
      }
      const permitidos = new Map(produto.adicionais.filter((pa) => pa.adicional.ativo).map((pa) => [pa.adicional.id, pa.adicional]));
      const escolhidos = [...new Set(item.adicionais)].map((id) => permitidos.get(id));
      if (escolhidos.some((a) => !a)) {
        indisponiveis.push({ produtoId: item.produtoId, motivo: `Adicional indisponível para ${produto.nome}` });
        continue;
      }
      const adicionais = escolhidos.map((a) => ({ id: a!.id, nome: a!.nome, precoCentavos: a!.precoCentavos }));
      const montado = CalculadoraPreco.montarItem(produto.nome, produto.precoCentavos, adicionais);
      cotados.push({
        produtoId: produto.id,
        nome: produto.nome,
        descricao: montado.descricao(),
        quantidade: item.quantidade,
        precoBaseCentavos: produto.precoCentavos,
        adicionais,
        precoUnitarioCentavos: montado.precoCentavos(),
        subtotalCentavos: montado.precoCentavos() * item.quantidade,
      });
    }

    return {
      itens: cotados,
      indisponiveis,
      totalCentavos: cotados.reduce((s, i) => s + i.subtotalCentavos, 0),
    };
  }
}
