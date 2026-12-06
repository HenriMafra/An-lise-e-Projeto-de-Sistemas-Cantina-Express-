import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ErroApi } from '../lib/api';
import { hora } from '../lib/formato';
import type { Cardapio, PedidoCozinha, StatusPedido } from '../lib/tipos';
import { Aviso } from '../components/Aviso';

const colunas: { status: StatusPedido; titulo: string; cor: string }[] = [
  { status: 'PAGO', titulo: 'Novos (pagos)', cor: 'border-sky-300' },
  { status: 'EM_PREPARO', titulo: 'Em preparo', cor: 'border-violet-300' },
  { status: 'PRONTO', titulo: 'Prontos para retirada', cor: 'border-green-300' },
];

/** RF09 — fila da cozinha em tempo real; RF10 — retirada; RF12 — esgotados; RF16 — cancelar com motivo. */
export function Cozinha() {
  const qc = useQueryClient();
  const fila = useQuery({ queryKey: ['fila'], queryFn: () => api<PedidoCozinha[]>('/cozinha/fila'), refetchInterval: 20_000 });
  const [erro, setErro] = useState('');
  const [mostrarEsgotados, setMostrarEsgotados] = useState(false);

  const executar = async (fn: () => Promise<unknown>) => {
    setErro('');
    try {
      await fn();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Erro');
    }
    qc.invalidateQueries({ queryKey: ['fila'] });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Cozinha</h1>
        <button className="btn-secundario text-sm" onClick={() => setMostrarEsgotados((v) => !v)}>
          {mostrarEsgotados ? 'Fechar' : 'Marcar esgotados'}
        </button>
      </div>
      <Aviso tipo="erro">{erro}</Aviso>
      {mostrarEsgotados && <Esgotados executar={executar} />}
      <div className="grid gap-4 md:grid-cols-3">
        {colunas.map((col) => {
          const pedidos = fila.data?.filter((p) => p.status === col.status) ?? [];
          return (
            <section key={col.status} className="space-y-3">
              <h2 className="font-semibold text-stone-600">
                {col.titulo} <span className="text-stone-400">({pedidos.length})</span>
              </h2>
              {pedidos.map((p) => (
                <CartaoPedido key={p.id} pedido={p} cor={col.cor} executar={executar} />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function CartaoPedido({ pedido, cor, executar }: { pedido: PedidoCozinha; cor: string; executar(fn: () => Promise<unknown>): void }) {
  const [codigo, setCodigo] = useState('');
  const status = (s: string) => executar(() => api(`/cozinha/pedidos/${pedido.id}/status`, { metodo: 'PATCH', corpo: { status: s } }));
  return (
    <article className={`cartao space-y-2 border-l-4 p-3 ${cor}`}>
      <div className="flex justify-between">
        <span className="text-lg font-black">#{pedido.numero}</span>
        <span className="text-sm font-semibold">🕒 {hora(pedido.retiradaEm)}</span>
      </div>
      <p className="text-sm text-stone-500">{pedido.cliente}</p>
      <ul className="text-sm">
        {pedido.itens.map((i, n) => (
          <li key={n}>
            <b>{i.quantidade}×</b> {i.nome}
            {i.adicionais.length > 0 && <span className="text-orange-700"> + {i.adicionais.map((a) => a.nome).join(', ')}</span>}
          </li>
        ))}
      </ul>
      {pedido.status === 'PAGO' && <button className="btn-primario w-full py-2" onClick={() => status('EM_PREPARO')}>Iniciar preparo</button>}
      {pedido.status === 'EM_PREPARO' && <button className="btn-primario w-full py-2" onClick={() => status('PRONTO')}>Marcar como pronto</button>}
      {pedido.status === 'PRONTO' && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            executar(() => api(`/cozinha/pedidos/${pedido.id}/retirada`, { corpo: { codigo } }));
          }}
        >
          <input className="campo py-2 font-mono tracking-widest" placeholder="Código" maxLength={4} inputMode="numeric" value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))} />
          <button className="btn-primario py-2" disabled={codigo.length !== 4}>Entregar</button>
        </form>
      )}
      {(pedido.status === 'PAGO' || pedido.status === 'EM_PREPARO') && (
        <button
          className="w-full text-xs text-red-600 hover:underline"
          onClick={() => {
            const motivo = prompt('Motivo do cancelamento (o cliente será avisado e estornado):');
            if (motivo) executar(() => api(`/cozinha/pedidos/${pedido.id}/cancelamento`, { corpo: { motivo } }));
          }}
        >
          Não consigo atender
        </button>
      )}
    </article>
  );
}

function Esgotados({ executar }: { executar(fn: () => Promise<unknown>): Promise<void> }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['cardapio'], queryFn: () => api<Cardapio>('/cardapio') });
  return (
    <div className="cartao flex flex-wrap gap-2 p-3">
      {data?.categorias.flatMap((c) => c.produtos).map((p) => (
        <button
          key={p.id}
          className={`rounded-full px-3 py-1 text-sm ${p.esgotado ? 'bg-stone-800 text-white line-through' : 'bg-stone-100'}`}
          onClick={() => executar(() => api(`/produtos/${p.id}/esgotado`, { metodo: 'PATCH', corpo: { esgotado: !p.esgotado } })).then(() => qc.invalidateQueries({ queryKey: ['cardapio'] }))}
        >
          {p.nome}
        </button>
      ))}
    </div>
  );
}
