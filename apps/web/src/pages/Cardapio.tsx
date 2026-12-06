import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { reais } from '../lib/formato';
import type { Cardapio as TCardapio, ProdutoCardapio } from '../lib/tipos';
import { useCarrinho } from '../carrinho/CarrinhoContext';
import { useAuth } from '../auth/AuthContext';
import { Aviso } from '../components/Aviso';

/** RF02 — cardápio do dia. Produto esgotado aparece sem botão de compra. */
export function Cardapio() {
  const { data, isLoading, error } = useQuery({ queryKey: ['cardapio'], queryFn: () => api<TCardapio>('/cardapio') });
  const [escolhido, setEscolhido] = useState<ProdutoCardapio | null>(null);
  const [adicionado, setAdicionado] = useState('');
  const { usuario } = useAuth();
  const ehCliente = !usuario || usuario.perfil === 'CLIENTE';

  if (isLoading) return <p className="text-stone-500">Carregando cardápio…</p>;
  if (error) return <Aviso tipo="erro">Não foi possível carregar o cardápio.</Aviso>;

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-gradient-to-br from-orange-500 to-orange-700 p-6 text-white sm:p-8">
        <h1 className="text-2xl font-black sm:text-3xl">Peça agora, retire sem fila.</h1>
        <p className="mt-1 text-orange-100">Escolha, pague pelo celular e só passe no balcão quando estiver pronto.</p>
      </section>
      {adicionado && <Aviso tipo="sucesso">{adicionado} adicionado ao carrinho.</Aviso>}
      {data!.categorias.length === 0 && <Aviso>Nenhum produto disponível hoje.</Aviso>}
      {data!.categorias.map((cat) => (
        <section key={cat.nome}>
          <h2 className="mb-3 text-lg font-bold">{cat.nome}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cat.produtos.map((p) => (
              <article key={p.id} className={`cartao flex overflow-hidden ${p.esgotado ? 'opacity-60' : ''}`}>
                {p.fotoUrl ? (
                  <img src={p.fotoUrl} alt={p.nome} loading="lazy" className="h-auto w-28 shrink-0 object-cover sm:w-32" />
                ) : (
                  <div className="grid w-28 shrink-0 place-items-center bg-orange-50 text-3xl">🍽️</div>
                )}
                <div className="flex flex-1 flex-col gap-1 p-3">
                  <h3 className="font-semibold leading-tight">{p.nome}</h3>
                  <p className="line-clamp-2 text-sm text-stone-500">{p.descricao}</p>
                  <div className="mt-auto flex items-center justify-between pt-2">
                    <span className="font-bold">{reais(p.precoCentavos)}</span>
                    {p.esgotado ? (
                      <span className="rounded-full bg-stone-200 px-3 py-1 text-xs font-semibold text-stone-600">Esgotado</span>
                    ) : (
                      ehCliente && (
                        <button className="btn-primario px-3 py-1.5 text-sm" onClick={() => setEscolhido(p)}>
                          Adicionar
                        </button>
                      )
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
      {escolhido && (
        <ModalAdicionais
          produto={escolhido}
          fechar={() => setEscolhido(null)}
          aoAdicionar={(nome) => {
            setEscolhido(null);
            setAdicionado(nome);
            setTimeout(() => setAdicionado(''), 2500);
          }}
        />
      )}
    </div>
  );
}

/** RF03 — personalização com adicionais. O preço mostrado é prévia; o oficial vem do servidor. */
function ModalAdicionais({ produto, fechar, aoAdicionar }: { produto: ProdutoCardapio; fechar(): void; aoAdicionar(nome: string): void }) {
  const { adicionar } = useCarrinho();
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [quantidade, setQuantidade] = useState(1);
  const unitario = produto.precoCentavos + produto.adicionais.filter((a) => selecionados.includes(a.id)).reduce((s, a) => s + a.precoCentavos, 0);

  return (
    <div className="fixed inset-0 z-30 grid place-items-end bg-black/40 sm:place-items-center" onClick={fechar}>
      <div className="cartao w-full max-w-md space-y-4 rounded-b-none p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div>
          <h3 className="text-lg font-bold">{produto.nome}</h3>
          <p className="text-sm text-stone-500">{produto.descricao}</p>
        </div>
        {produto.adicionais.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="rotulo">Adicionais</legend>
            {produto.adicionais.map((a) => (
              <label key={a.id} className="flex cursor-pointer items-center justify-between rounded-xl border border-stone-200 px-3 py-2">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="accent-orange-600"
                    checked={selecionados.includes(a.id)}
                    onChange={(e) => setSelecionados((s) => (e.target.checked ? [...s, a.id] : s.filter((x) => x !== a.id)))}
                  />
                  {a.nome}
                </span>
                <span className="text-sm text-stone-600">+ {reais(a.precoCentavos)}</span>
              </label>
            ))}
          </fieldset>
        )}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button className="btn-secundario h-9 w-9 p-0" onClick={() => setQuantidade((q) => Math.max(1, q - 1))}>
              −
            </button>
            <span className="w-6 text-center font-semibold">{quantidade}</span>
            <button className="btn-secundario h-9 w-9 p-0" onClick={() => setQuantidade((q) => Math.min(20, q + 1))}>
              +
            </button>
          </div>
          <button
            className="btn-primario"
            onClick={() => {
              adicionar({ produtoId: produto.id, nome: produto.nome, quantidade, adicionais: selecionados });
              aoAdicionar(produto.nome);
            }}
          >
            Adicionar · {reais(unitario * quantidade)}
          </button>
        </div>
      </div>
    </div>
  );
}
