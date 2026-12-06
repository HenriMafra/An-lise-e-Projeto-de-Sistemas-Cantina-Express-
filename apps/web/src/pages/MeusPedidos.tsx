import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useCarrinho } from '../carrinho/CarrinhoContext';
import { Aviso } from '../components/Aviso';
import { dataHora, reais } from '../lib/formato';
import type { PedidoCliente } from '../lib/tipos';
import { SeloStatus } from '../components/StatusPedido';

interface Repeticao {
  itens: { produtoId: string; nome: string; quantidade: number; adicionais: { id: string }[] }[];
  avisos: string[];
}

/** RF14 — histórico dos pedidos e "repetir pedido". */
export function MeusPedidos() {
  const { data, isLoading } = useQuery({ queryKey: ['pedidos', 'meus'], queryFn: () => api<PedidoCliente[]>('/pedidos/meus') });
  const carrinho = useCarrinho();
  const navegar = useNavigate();
  const [aviso, setAviso] = useState('');

  async function repetir(id: string) {
    const r = await api<Repeticao>(`/pedidos/${id}/repetir`);
    if (!r.itens.length) return setAviso(r.avisos.join('. ') || 'Nenhum item está disponível agora.');
    carrinho.substituir(r.itens.map((i) => ({ produtoId: i.produtoId, nome: i.nome, quantidade: i.quantidade, adicionais: i.adicionais.map((a) => a.id) })));
    navegar('/carrinho', { state: { avisos: r.avisos } });
  }

  if (isLoading) return <p className="text-stone-500">Carregando…</p>;
  if (!data?.length)
    return (
      <div className="cartao mx-auto max-w-md p-6 text-center">
        <p>Você ainda não fez pedidos.</p>
        <Link to="/" className="btn-primario mt-3">Ver cardápio</Link>
      </div>
    );
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <h1 className="text-xl font-bold">Meus pedidos</h1>
      <Aviso tipo="alerta">{aviso}</Aviso>
      {data.map((p) => (
        <div key={p.id} className="cartao flex items-center gap-3 p-4">
          <Link to={`/pedidos/${p.id}`} className="flex-1">
            <p className="font-semibold">Pedido #{p.numero} · {reais(p.totalCentavos)}</p>
            <p className="text-sm text-stone-500">
              {dataHora(p.criadoEm)} · {p.itens.map((i) => `${i.quantidade}× ${i.nome}`).join(', ')}
            </p>
          </Link>
          <div className="flex flex-col items-end gap-2">
            <SeloStatus status={p.status} rotulo={p.statusRotulo} />
            <button className="text-sm font-semibold text-marca hover:underline" onClick={() => repetir(p.id)}>
              Repetir
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
