import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ErroApi } from '../lib/api';
import { hora, reais } from '../lib/formato';
import type { PedidoCliente } from '../lib/tipos';
import { Aviso } from '../components/Aviso';
import { LinhaDoTempo, SeloStatus } from '../components/StatusPedido';
import { FormCartao, type DadosCartao } from '../components/FormCartao';

/** RF06 — acompanhamento do pedido em tempo real; RF05 — pagamento; RF08 — cancelamento. */
export function Pedido() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const [erro, setErro] = useState(params.get('erro') ?? '');
  const { data: pedido, isLoading } = useQuery({
    queryKey: ['pedidos', id],
    queryFn: () => api<PedidoCliente>(`/pedidos/${id}`),
    // O WebSocket atualiza na hora; o polling lento é só uma rede de segurança.
    refetchInterval: 15_000,
  });
  const recarregar = () => qc.invalidateQueries({ queryKey: ['pedidos'] });

  useEffect(() => {
    if (params.get('erro')) setParams({}, { replace: true });
  }, [params, setParams]);

  const acao = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: recarregar,
    onError: (e) => setErro(e instanceof ErroApi ? e.message : 'Erro'),
  });

  if (isLoading || !pedido) return <p className="text-stone-500">Carregando pedido…</p>;
  const aguardando = pedido.status === 'AGUARDANDO_PAGAMENTO';

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="cartao space-y-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-stone-500">Pedido #{pedido.numero}</p>
            <h1 className="text-xl font-bold">Retirada às {hora(pedido.retiradaEm)}</h1>
          </div>
          <SeloStatus status={pedido.status} rotulo={pedido.statusRotulo} />
        </div>
        {!['CANCELADO', 'NAO_RETIRADO'].includes(pedido.status) && <LinhaDoTempo status={pedido.status} />}

        {['PAGO', 'EM_PREPARO', 'PRONTO'].includes(pedido.status) && (
          <div className={`rounded-2xl p-4 text-center ${pedido.status === 'PRONTO' ? 'bg-green-50' : 'bg-orange-50'}`}>
            <p className="text-sm">{pedido.status === 'PRONTO' ? '🎉 Seu pedido está pronto! Informe o código no balcão:' : 'Código de retirada'}</p>
            <p className="font-mono text-5xl font-black tracking-[0.3em] text-marca-escura">{pedido.codigoRetirada}</p>
          </div>
        )}
        {pedido.status === 'CANCELADO' && (
          <Aviso tipo="erro">
            Pedido cancelado: {pedido.motivoCancelamento}. {pedido.estornado && 'O valor foi estornado integralmente.'}
          </Aviso>
        )}
        {pedido.status === 'NAO_RETIRADO' && <Aviso tipo="alerta">O pedido não foi retirado até o fim do turno.</Aviso>}
        <Aviso tipo="erro">{erro}</Aviso>

        {aguardando && <Pagamento pedido={pedido} executar={(fn) => { setErro(''); acao.mutate(fn); }} ocupado={acao.isPending} />}

        <ul className="divide-y divide-stone-100 text-sm">
          {pedido.itens.map((i, n) => (
            <li key={n} className="flex justify-between py-2">
              <span>
                {i.quantidade}× {i.nome}
                {i.adicionais.length > 0 && <span className="text-stone-500"> + {i.adicionais.map((a) => a.nome).join(', ')}</span>}
              </span>
              <span>{reais(i.precoUnitarioCentavos * i.quantidade)}</span>
            </li>
          ))}
          <li className="flex justify-between py-2 font-bold">
            <span>Total</span>
            <span>{reais(pedido.totalCentavos)}</span>
          </li>
        </ul>

        {pedido.podeCancelar && (
          <button
            className="btn-secundario w-full text-red-700"
            disabled={acao.isPending}
            onClick={() => confirm('Cancelar este pedido?' + (pedido.status === 'PAGO' ? ' O valor será estornado.' : '')) && acao.mutate(() => api(`/pedidos/${pedido.id}/cancelamento`, { metodo: 'POST' }))}
          >
            Cancelar pedido
          </button>
        )}
      </div>
      <Link to="/pedidos" className="block text-center text-sm text-marca">Ver todos os meus pedidos</Link>
    </div>
  );
}

function Pagamento({ pedido, executar, ocupado }: { pedido: PedidoCliente; executar(fn: () => Promise<unknown>): void; ocupado: boolean }) {
  const [restante, setRestante] = useState(0);
  const [metodo, setMetodo] = useState<'PIX' | 'CARTAO'>(pedido.pagamento?.metodo ?? 'PIX');
  const [cartao, setCartao] = useState<DadosCartao>({ numero: '4111 1111 1111 1111', validade: '12/30', cvv: '123' });
  useEffect(() => {
    const t = setInterval(() => setRestante(Math.max(0, new Date(pedido.expiraEm).getTime() - Date.now())), 1000);
    return () => clearInterval(t);
  }, [pedido.expiraEm]);
  const pix = pedido.pagamento?.status === 'PENDENTE' && pedido.pagamento.pixCopiaECola;
  const processandoCartao = pedido.pagamento?.status === 'PENDENTE' && pedido.pagamento.metodo === 'CARTAO';
  const mmss = `${String(Math.floor(restante / 60000)).padStart(2, '0')}:${String(Math.floor((restante % 60000) / 1000)).padStart(2, '0')}`;

  async function novaCobranca() {
    let cartaoToken: string | undefined;
    if (metodo === 'CARTAO') {
      const [mes, ano] = cartao.validade.split('/');
      cartaoToken = (await api<{ id: string }>('/sandbox/cartao/tokens', { corpo: { numero: cartao.numero, mesValidade: mes, anoValidade: 2000 + Number(ano), cvv: cartao.cvv } })).id;
    }
    await api(`/pedidos/${pedido.id}/pagamento`, { corpo: { metodo, cartaoToken } });
  }

  return (
    <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
      <p className="text-sm">
        Pague em até <b className="font-mono">{mmss}</b>. Depois disso o pedido é cancelado automaticamente.
      </p>
      {pix ? (
        <>
          <p className="text-sm font-semibold">Pix copia e cola</p>
          <textarea readOnly className="campo h-20 font-mono text-xs" value={pedido.pagamento!.pixCopiaECola!} onFocus={(e) => e.target.select()} />
          <div className="grid gap-2 sm:grid-cols-2">
            <button className="btn-secundario" onClick={() => navigator.clipboard?.writeText(pedido.pagamento!.pixCopiaECola!)}>Copiar código</button>
            <button className="btn-primario" disabled={ocupado} onClick={() => executar(() => api(`/sandbox/pix/${pedido.pagamento!.referencia}/pagar`, { metodo: 'POST' }))}>
              Simular pagamento no banco
            </button>
          </div>
          <p className="text-xs text-stone-500">Ambiente de testes: o botão faz o papel do app do banco, que avisa a cantina pelo webhook.</p>
        </>
      ) : processandoCartao ? (
        <p className="text-sm">⏳ Processando o cartão com a operadora…</p>
      ) : (
        <>
          {pedido.pagamento?.status === 'RECUSADO' && <Aviso tipo="erro">Pagamento recusado. Tente outro cartão ou Pix.</Aviso>}
          <div className="grid grid-cols-2 gap-2">
            {(['PIX', 'CARTAO'] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMetodo(m)} className={`btn ${metodo === m ? 'bg-orange-100 text-marca-escura ring-2 ring-marca' : 'border border-stone-300 bg-white'}`}>
                {m === 'PIX' ? '⚡ Pix' : '💳 Cartão'}
              </button>
            ))}
          </div>
          {metodo === 'CARTAO' && <FormCartao valor={cartao} onChange={setCartao} />}
          <button className="btn-primario w-full" disabled={ocupado} onClick={() => executar(novaCobranca)}>
            {pedido.pagamento ? 'Tentar novamente' : 'Pagar'}
          </button>
        </>
      )}
    </div>
  );
}
