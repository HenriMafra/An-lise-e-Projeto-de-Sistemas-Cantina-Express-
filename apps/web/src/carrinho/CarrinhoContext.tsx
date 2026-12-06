import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/**
 * O carrinho fica no navegador (localStorage): não ocupa o servidor enquanto o
 * cliente escolhe. O PREÇO, porém, sempre vem do servidor (/carrinho/cotacao).
 */
export interface ItemCarrinho {
  chave: string;
  produtoId: string;
  nome: string;
  quantidade: number;
  adicionais: string[];
}

interface CarrinhoValor {
  itens: ItemCarrinho[];
  quantidadeTotal: number;
  adicionar(item: Omit<ItemCarrinho, 'chave'>): void;
  alterarQuantidade(chave: string, quantidade: number): void;
  remover(chave: string): void;
  removerProdutos(ids: string[]): void;
  substituir(itens: Omit<ItemCarrinho, 'chave'>[]): void;
  limpar(): void;
}

const CHAVE = 'cantina.carrinho';
const Ctx = createContext<CarrinhoValor | null>(null);
const chaveDe = (i: Omit<ItemCarrinho, 'chave'>) => `${i.produtoId}:${[...i.adicionais].sort().join(',')}`;

export function CarrinhoProvider({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<ItemCarrinho[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(CHAVE) ?? '[]');
    } catch {
      return [];
    }
  });
  useEffect(() => localStorage.setItem(CHAVE, JSON.stringify(itens)), [itens]);

  const adicionar: CarrinhoValor['adicionar'] = (novo) => {
    const chave = chaveDe(novo);
    setItens((atual) => {
      const existente = atual.find((i) => i.chave === chave);
      if (existente) return atual.map((i) => (i.chave === chave ? { ...i, quantidade: Math.min(20, i.quantidade + novo.quantidade) } : i));
      return [...atual, { ...novo, chave }];
    });
  };

  const valor: CarrinhoValor = {
    itens,
    quantidadeTotal: itens.reduce((s, i) => s + i.quantidade, 0),
    adicionar,
    alterarQuantidade: (chave, q) => setItens((a) => a.map((i) => (i.chave === chave ? { ...i, quantidade: Math.max(1, Math.min(20, q)) } : i))),
    remover: (chave) => setItens((a) => a.filter((i) => i.chave !== chave)),
    removerProdutos: (ids) => setItens((a) => a.filter((i) => !ids.includes(i.produtoId))),
    substituir: (novos) => setItens(novos.map((n) => ({ ...n, chave: chaveDe(n) }))),
    limpar: () => setItens([]),
  };
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useCarrinho() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCarrinho fora do CarrinhoProvider');
  return ctx;
}
