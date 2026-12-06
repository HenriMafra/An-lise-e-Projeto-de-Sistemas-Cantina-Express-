import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { dataHora, reais } from '../lib/formato';
import type { PedidoCliente } from '../lib/tipos';
import { SeloStatus } from '../components/StatusPedido';

/** Histórico dos pedidos do cliente. */
export function MeusPedidos() {
  const { data, isLoading } = useQuery({ queryKey: ['pedidos', 'meus'], queryFn: () => api<PedidoCliente[]>('/pedidos/meus') });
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
      {data.map((p) => (
        <div key={p.id} className="cartao flex items-center gap-3 p-4">
          <Link to={`/pedidos/${p.id}`} className="flex-1">
            <p className="font-semibold">Pedido #{p.numero} · {reais(p.totalCentavos)}</p>
            <p className="text-sm text-stone-500">
              {dataHora(p.criadoEm)} · {p.itens.map((i) => `${i.quantidade}× ${i.nome}`).join(', ')}
            </p>
          </Link>
          <SeloStatus status={p.status} rotulo={p.statusRotulo} />
        </div>
      ))}
    </div>
  );
}
