import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { useCarrinho } from '../carrinho/CarrinhoContext';
import { Aviso } from '../components/Aviso';
import { api, ErroApi } from '../lib/api';
import { hora, reais } from '../lib/formato';
import type { Horario, PedidoCliente } from '../lib/tipos';
import { FormCartao, type DadosCartao } from '../components/FormCartao';

/** RF04 (horário) + RF05 (pagamento). Pedido de um item chega ao pagamento em poucos toques (RNF10). */
export function Checkout({ totalCentavos }: { totalCentavos: number }) {
  const { usuario } = useAuth();
  const carrinho = useCarrinho();
  const navegar = useNavigate();
  const horarios = useQuery({ queryKey: ['horarios'], queryFn: () => api<Horario[]>('/horarios-disponiveis'), enabled: !!usuario, refetchInterval: 30_000 });
  const [retiradaEm, setRetiradaEm] = useState('');
  const [metodo, setMetodo] = useState<'PIX' | 'CARTAO'>('PIX');
  const [cartao, setCartao] = useState<DadosCartao>({ numero: '4111 1111 1111 1111', validade: '12/30', cvv: '123' });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  // Já deixa o primeiro horário disponível selecionado (menos toques — RNF10).
  useEffect(() => {
    if (!retiradaEm && horarios.data?.length) setRetiradaEm(horarios.data[0].inicio);
  }, [horarios.data, retiradaEm]);

  if (!usuario)
    return (
      <aside className="cartao h-fit space-y-3 p-4">
        <h2 className="font-bold">Finalizar pedido</h2>
        <Link to="/entrar?voltar=/carrinho" className="btn-primario w-full">Entrar para continuar</Link>
      </aside>
    );

  async function confirmar() {
    setErro('');
    setEnviando(true);
    let pedidoId: string | undefined;
    try {
      const itens = carrinho.itens.map(({ produtoId, quantidade, adicionais }) => ({ produtoId, quantidade, adicionais }));
      const pedido = await api<PedidoCliente>('/pedidos', { corpo: { itens, retiradaEm } });
      pedidoId = pedido.id;
      carrinho.limpar();
      let cartaoToken: string | undefined;
      if (metodo === 'CARTAO') {
        // O número do cartão vai para o GATEWAY (aqui, o sandbox), que devolve um token. A cantina só recebe o token.
        const [mes, ano] = cartao.validade.split('/');
        cartaoToken = (await api<{ id: string }>('/sandbox/cartao/tokens', { corpo: { numero: cartao.numero, mesValidade: mes, anoValidade: 2000 + Number(ano), cvv: cartao.cvv } })).id;
      }
      await api(`/pedidos/${pedido.id}/pagamento`, { corpo: { metodo, cartaoToken } });
      navegar(`/pedidos/${pedido.id}`);
    } catch (e) {
      // Pedido criado mas pagamento falhou (ex.: gateway fora do ar): vai para a tela do pedido, que permite tentar de novo.
      if (pedidoId) return navegar(`/pedidos/${pedidoId}?erro=${encodeURIComponent(e instanceof ErroApi ? e.message : 'Falha no pagamento')}`);
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível criar o pedido');
      horarios.refetch();
    } finally {
      setEnviando(false);
    }
  }

  return (
    <aside className="cartao h-fit space-y-4 p-4">
      <h2 className="font-bold">Finalizar pedido</h2>
      <Aviso tipo="erro">{erro}</Aviso>
      <div>
        <label className="rotulo" htmlFor="horario">Horário de retirada</label>
        {horarios.data?.length === 0 ? (
          <Aviso tipo="alerta">Não há horários disponíveis agora. A cantina funciona de segunda a sábado, das 7h às 22h.</Aviso>
        ) : (
          <select id="horario" className="campo" value={retiradaEm} onChange={(e) => setRetiradaEm(e.target.value)}>
            {horarios.data?.map((h) => (
              <option key={h.inicio} value={h.inicio}>
                {hora(h.inicio)} – {hora(new Date(new Date(h.inicio).getTime() + 600_000).toISOString())} · {h.turnoNome} ({h.vagas} vagas)
              </option>
            ))}
          </select>
        )}
      </div>
      <fieldset>
        <legend className="rotulo">Pagamento</legend>
        <div className="grid grid-cols-2 gap-2">
          {(['PIX', 'CARTAO'] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMetodo(m)} className={`btn ${metodo === m ? 'bg-orange-100 text-marca-escura ring-2 ring-marca' : 'border border-stone-300 bg-white'}`}>
              {m === 'PIX' ? '⚡ Pix' : '💳 Cartão de crédito'}
            </button>
          ))}
        </div>
      </fieldset>
      {metodo === 'CARTAO' && <FormCartao valor={cartao} onChange={setCartao} />}
      <Aviso tipo="alerta">
        Se o pedido ficar pronto e não for retirado até o fim do turno, ele será marcado como <b>não retirado, sem estorno</b>.
      </Aviso>
      <button className="btn-primario w-full" disabled={enviando || !retiradaEm || totalCentavos === 0} onClick={confirmar}>
        {enviando ? 'Processando…' : `Confirmar e pagar ${reais(totalCentavos)}`}
      </button>
    </aside>
  );
}
