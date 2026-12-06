import type { Db } from '../database/Database.js';

export interface AdicionalCardapio {
  id: string;
  nome: string;
  precoCentavos: number;
}
export interface ProdutoCardapio {
  id: string;
  nome: string;
  descricao: string;
  categoria: string;
  precoCentavos: number;
  fotoUrl: string | null;
  esgotado: boolean;
  adicionais: AdicionalCardapio[];
}
export interface Cardapio {
  geradoEm: string;
  categorias: { nome: string; produtos: ProdutoCardapio[] }[];
}

/** ISP: interface pequena só de leitura. Quem só lê o cardápio não depende de métodos de admin. */
export interface CardapioLeitura {
  obter(): Promise<Cardapio>;
}

/** Serviço real: consulta o banco (RF02). */
export class CardapioService implements CardapioLeitura {
  constructor(private readonly db: Db) {}

  async obter(): Promise<Cardapio> {
    const produtos = await this.db.produto.findMany({
      where: { ativo: true },
      orderBy: [{ categoria: 'asc' }, { nome: 'asc' }],
      include: { adicionais: { include: { adicional: true } } },
    });

    const categorias = new Map<string, ProdutoCardapio[]>();
    for (const p of produtos) {
      const lista = categorias.get(p.categoria) ?? [];
      lista.push({
        id: p.id,
        nome: p.nome,
        descricao: p.descricao,
        categoria: p.categoria,
        precoCentavos: p.precoCentavos,
        fotoUrl: p.fotoUrl,
        esgotado: p.esgotado,
        adicionais: p.adicionais
          .map((pa) => pa.adicional)
          .filter((a) => a.ativo)
          .sort((a, b) => a.nome.localeCompare(b.nome))
          .map((a) => ({ id: a.id, nome: a.nome, precoCentavos: a.precoCentavos })),
      });
      categorias.set(p.categoria, lista);
    }
    return {
      geradoEm: new Date().toISOString(),
      categorias: [...categorias].map(([nome, produtos]) => ({ nome, produtos })),
    };
  }
}
