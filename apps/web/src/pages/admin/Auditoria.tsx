import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { dataHora } from '../../lib/formato';

interface Log {
  id: string;
  acao: string;
  entidade: string;
  entidadeId: string;
  detalhes: Record<string, unknown> | null;
  dataHora: string;
  usuario: { nome: string; perfil: string } | null;
}

/** RNF12 — trilha de auditoria: quem mudou o quê e quando (somente leitura). */
export function AdminAuditoria() {
  const [entidade, setEntidade] = useState('');
  const [pagina, setPagina] = useState(1);
  const { data = [] } = useQuery({
    queryKey: ['auditoria', entidade, pagina],
    queryFn: () => api<Log[]>(`/auditoria?pagina=${pagina}${entidade ? `&entidade=${entidade}` : ''}`),
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-xl font-bold">Auditoria</h1>
        <select className="campo w-auto" value={entidade} onChange={(e) => { setEntidade(e.target.value); setPagina(1); }}>
          <option value="">Tudo</option>
          <option value="pedido">Pedidos</option>
          <option value="produto">Produtos</option>
          <option value="pagamento">Pagamentos</option>
          <option value="usuario">Usuários</option>
        </select>
      </div>
      <div className="cartao overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-left text-stone-500">
            <tr><th className="px-3 py-2">Quando</th><th className="px-3 py-2">Quem</th><th className="px-3 py-2">Ação</th><th className="px-3 py-2">Detalhes</th></tr>
          </thead>
          <tbody>
            {data.map((l) => (
              <tr key={l.id} className="border-t border-stone-100 align-top">
                <td className="whitespace-nowrap px-3 py-2">{dataHora(l.dataHora)}</td>
                <td className="px-3 py-2">{l.usuario ? `${l.usuario.nome} (${l.usuario.perfil.toLowerCase()})` : <em className="text-stone-400">sistema</em>}</td>
                <td className="px-3 py-2"><span className="font-mono text-xs">{l.acao}</span><br /><span className="text-xs text-stone-400">{l.entidade} {l.entidadeId.slice(0, 8)}</span></td>
                <td className="px-3 py-2 font-mono text-xs text-stone-600">{l.detalhes ? Object.entries(l.detalhes).filter(([, v]) => v != null).map(([k, v]) => `${k}: ${String(v)}`).join(' · ') : ''}</td>
              </tr>
            ))}
            {data.length === 0 && <tr><td colSpan={4} className="px-3 py-4 text-stone-400">Nenhum registro.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex justify-between">
        <button className="btn-secundario" disabled={pagina === 1} onClick={() => setPagina((p) => p - 1)}>← Mais recentes</button>
        <button className="btn-secundario" disabled={data.length < 50} onClick={() => setPagina((p) => p + 1)}>Mais antigos →</button>
      </div>
    </div>
  );
}
