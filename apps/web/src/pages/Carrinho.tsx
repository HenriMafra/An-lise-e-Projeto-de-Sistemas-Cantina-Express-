import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { reais } from '../lib/formato';
import type { Cotacao } from '../lib/tipos';
import { useCarrinho } from '../carrinho/CarrinhoContext';
import { Aviso } from '../components/Aviso';
import { Checkout } from './Checkout';

/** RF03 — carrinho. Os valores exibidos vêm da cotação do servidor (Decorators). */
export function Carrinho() {
  const carrinho = useCarrinho();
  const avisosRepeticao = (useLocation().state as { avisos?: string[] } | null)?.avisos ?? [];
  const corpo = carrinho.itens.map(({ produtoId, quantidade, adicionais }) => ({ produtoId, quantidade, adicionais }));
  const { data: cotacao, isFetching } = useQuery({
    queryKey: ['cotacao', corpo],
    queryFn: () => api<Cotacao>('/carrinho/cotacao', { corpo: { itens: corpo } }),
    enabled: corpo.length > 0,
  });

  // RF12: item que esgotou some do carrinho de quem ainda não pagou.
  const indisponiveis = cotacao?.indisponiveis ?? [];
  useEffect(() => {
    if (indisponiveis.length) carrinho.removerProdutos(indisponiveis.map((i) => i.produtoId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(indisponiveis)]);

  if (carrinho.itens.length === 0)
    return (
      <div className="cartao mx-auto max-w-md space-y-3 p-6 text-center">
        <p className="text-4xl">🛒</p>
        <p>Seu carrinho está vazio.</p>
        {indisponiveis.length > 0 && <Aviso tipo="alerta">{indisponiveis.map((i) => i.motivo).join('; ')}</Aviso>}
        <Link to="/" className="btn-primario">Ver cardápio</Link>
      </div>
    );

  const cotado = (produtoId: string, adicionais: string[]) =>
    cotacao?.itens.find((i) => i.produtoId === produtoId && i.adicionais.map((a) => a.id).sort().join() === [...adicionais].sort().join());

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <section className="cartao divide-y divide-stone-100">
        <h1 className="p-4 text-xl font-bold">Seu carrinho</h1>
        {avisosRepeticao.length > 0 && (
          <div className="p-4">
            <Aviso tipo="alerta">Pedido repetido com os preços de hoje. {avisosRepeticao.join('. ')}.</Aviso>
          </div>
        )}
        {indisponiveis.length > 0 && (
          <div className="p-4">
            <Aviso tipo="alerta">Removemos itens indisponíveis: {indisponiveis.map((i) => i.motivo).join('; ')}</Aviso>
          </div>
        )}
        {carrinho.itens.map((item) => {
          const c = cotado(item.produtoId, item.adicionais);
          return (
            <div key={item.chave} className="flex items-center gap-3 p-4">
              <div className="flex-1">
                <p className="font-semibold">{c?.descricao ?? item.nome}</p>
                <p className="text-sm text-stone-500">{c ? `${reais(c.precoUnitarioCentavos)} cada` : '…'}</p>
              </div>
              <div className="flex items-center gap-1">
                <button className="btn-secundario h-8 w-8 p-0" onClick={() => carrinho.alterarQuantidade(item.chave, item.quantidade - 1)}>−</button>
                <span className="w-6 text-center">{item.quantidade}</span>
                <button className="btn-secundario h-8 w-8 p-0" onClick={() => carrinho.alterarQuantidade(item.chave, item.quantidade + 1)}>+</button>
              </div>
              <span className="w-20 text-right font-semibold">{c ? reais(c.subtotalCentavos) : ''}</span>
              <button className="text-stone-400 hover:text-red-600" aria-label="Remover" onClick={() => carrinho.remover(item.chave)}>✕</button>
            </div>
          );
        })}
        <div className="flex justify-between p-4 text-lg font-bold">
          <span>Total</span>
          <span>{cotacao ? reais(cotacao.totalCentavos) : isFetching ? '…' : ''}</span>
        </div>
      </section>
      <Checkout totalCentavos={cotacao?.totalCentavos ?? 0} />
    </div>
  );
}
