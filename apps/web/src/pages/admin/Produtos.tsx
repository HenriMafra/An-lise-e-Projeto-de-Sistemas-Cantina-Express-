import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ErroApi } from '../../lib/api';
import { reais } from '../../lib/formato';
import { Aviso } from '../../components/Aviso';

interface Produto {
  id: string;
  nome: string;
  descricao: string;
  categoria: string;
  precoCentavos: number;
  fotoUrl: string | null;
  ativo: boolean;
  esgotado: boolean;
  adicionais: { adicionalId: string }[];
}
interface Adicional {
  id: string;
  nome: string;
  precoCentavos: number;
  ativo: boolean;
}

const vazio = { id: '', nome: '', descricao: '', categoria: 'Lanches', preco: '', fotoUrl: '', adicionais: [] as string[] };
const paraCentavos = (texto: string) => Math.round(Number(texto.replace(',', '.')) * 100);

/** RF11 — painel do administrador: produtos, adicionais e preços. RF12 — esgotado. */
export function AdminProdutos() {
  const qc = useQueryClient();
  const produtos = useQuery({ queryKey: ['admin-produtos'], queryFn: () => api<Produto[]>('/produtos') });
  const adicionais = useQuery({ queryKey: ['admin-adicionais'], queryFn: () => api<Adicional[]>('/adicionais') });
  const [form, setForm] = useState(vazio);
  const [novoAdicional, setNovoAdicional] = useState({ nome: '', preco: '' });
  const [erro, setErro] = useState('');

  const atualizarTudo = () => {
    qc.invalidateQueries({ queryKey: ['admin-produtos'] });
    qc.invalidateQueries({ queryKey: ['admin-adicionais'] });
    qc.invalidateQueries({ queryKey: ['cardapio'] });
  };
  const comErro = (fn: () => Promise<unknown>) => async () => {
    setErro('');
    try {
      await fn();
      atualizarTudo();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Erro');
    }
  };

  const salvar = useMutation({
    mutationFn: async () => {
      const corpo = {
        nome: form.nome,
        descricao: form.descricao,
        categoria: form.categoria,
        precoCentavos: paraCentavos(form.preco),
        fotoUrl: form.fotoUrl || null,
        adicionais: form.adicionais,
      };
      return form.id ? api(`/produtos/${form.id}`, { metodo: 'PUT', corpo }) : api('/produtos', { corpo });
    },
    onSuccess: () => {
      setForm(vazio);
      atualizarTudo();
    },
    onError: (e) => setErro(e.message),
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    salvar.mutate();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <section className="cartao overflow-x-auto">
        <h1 className="p-4 text-xl font-bold">Produtos</h1>
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-left text-stone-500">
            <tr>
              <th className="p-3">Produto</th>
              <th className="p-3">Preço</th>
              <th className="p-3">Situação</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {produtos.data?.map((p) => (
              <tr key={p.id} className={p.ativo ? '' : 'text-stone-400'}>
                <td className="p-3">
                  <p className="font-semibold">{p.nome}</p>
                  <p className="text-xs text-stone-500">{p.categoria}</p>
                </td>
                <td className="p-3">{reais(p.precoCentavos)}</td>
                <td className="p-3">
                  {!p.ativo ? 'Inativo' : (
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="accent-orange-600"
                        checked={p.esgotado}
                        onChange={comErro(() => api(`/produtos/${p.id}/esgotado`, { metodo: 'PATCH', corpo: { esgotado: !p.esgotado } }))}
                      />
                      Esgotado
                    </label>
                  )}
                </td>
                <td className="space-x-2 whitespace-nowrap p-3 text-right">
                  <button
                    className="text-marca hover:underline"
                    onClick={() =>
                      setForm({
                        id: p.id,
                        nome: p.nome,
                        descricao: p.descricao,
                        categoria: p.categoria,
                        preco: (p.precoCentavos / 100).toFixed(2),
                        fotoUrl: p.fotoUrl ?? '',
                        adicionais: p.adicionais.map((a) => a.adicionalId),
                      })
                    }
                  >
                    Editar
                  </button>
                  {p.ativo ? (
                    <button className="text-red-600 hover:underline" onClick={comErro(() => api(`/produtos/${p.id}`, { metodo: 'DELETE' }))}>Desativar</button>
                  ) : (
                    <button className="text-green-700 hover:underline" onClick={comErro(() => api(`/produtos/${p.id}`, { metodo: 'PUT', corpo: { ativo: true } }))}>Reativar</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="space-y-6">
        <Aviso tipo="erro">{erro}</Aviso>
        <form onSubmit={enviar} className="cartao space-y-3 p-4">
          <h2 className="font-bold">{form.id ? 'Editar produto' : 'Novo produto'}</h2>
          <input className="campo" placeholder="Nome" required value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
          <input className="campo" placeholder="Descrição" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <input className="campo" placeholder="Categoria" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} />
            <input className="campo" placeholder="Preço (R$)" inputMode="decimal" required value={form.preco} onChange={(e) => setForm({ ...form, preco: e.target.value })} />
          </div>
          <input className="campo" placeholder="URL da foto (opcional)" value={form.fotoUrl} onChange={(e) => setForm({ ...form, fotoUrl: e.target.value })} />
          <fieldset className="flex flex-wrap gap-2">
            <legend className="rotulo">Adicionais permitidos</legend>
            {adicionais.data?.filter((a) => a.ativo).map((a) => (
              <label key={a.id} className="flex items-center gap-1 rounded-lg border border-stone-200 px-2 py-1 text-sm">
                <input
                  type="checkbox"
                  className="accent-orange-600"
                  checked={form.adicionais.includes(a.id)}
                  onChange={(e) => setForm({ ...form, adicionais: e.target.checked ? [...form.adicionais, a.id] : form.adicionais.filter((x) => x !== a.id) })}
                />
                {a.nome}
              </label>
            ))}
          </fieldset>
          <div className="flex gap-2">
            <button className="btn-primario flex-1" disabled={salvar.isPending}>Salvar</button>
            {form.id && <button type="button" className="btn-secundario" onClick={() => setForm(vazio)}>Cancelar</button>}
          </div>
        </form>

        <section className="cartao space-y-3 p-4">
          <h2 className="font-bold">Adicionais</h2>
          <ul className="space-y-1 text-sm">
            {adicionais.data?.map((a) => (
              <li key={a.id} className="flex justify-between">
                <span className={a.ativo ? '' : 'text-stone-400 line-through'}>{a.nome}</span>
                <span>
                  {reais(a.precoCentavos)}{' '}
                  <button className="ml-2 text-xs text-marca hover:underline" onClick={comErro(() => api(`/adicionais/${a.id}`, { metodo: 'PUT', corpo: { ativo: !a.ativo } }))}>
                    {a.ativo ? 'desativar' : 'ativar'}
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              await comErro(() => api('/adicionais', { corpo: { nome: novoAdicional.nome, precoCentavos: paraCentavos(novoAdicional.preco) } }))();
              setNovoAdicional({ nome: '', preco: '' });
            }}
          >
            <input className="campo" placeholder="Nome" required value={novoAdicional.nome} onChange={(e) => setNovoAdicional({ ...novoAdicional, nome: e.target.value })} />
            <input className="campo w-24" placeholder="R$" required value={novoAdicional.preco} onChange={(e) => setNovoAdicional({ ...novoAdicional, preco: e.target.value })} />
            <button className="btn-secundario">+</button>
          </form>
        </section>
      </div>
    </div>
  );
}
