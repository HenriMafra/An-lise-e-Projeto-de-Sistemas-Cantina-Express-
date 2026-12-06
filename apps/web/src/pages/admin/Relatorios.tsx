import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { baixar } from '../../lib/download';
import { reais } from '../../lib/formato';

interface RelatorioVendas {
  de: string;
  ate: string;
  totalCentavos: number;
  pedidos: number;
  ticketMedioCentavos: number;
  porDia: { dia: string; pedidos: number; totalCentavos: number }[];
  porProduto: { produto: string; quantidade: number; totalCentavos: number }[];
  porMetodo: { metodo: string; totalCentavos: number }[];
}

const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const inicioDoMes = () => `${hoje().slice(0, 8)}01`;

/** RF13 — relatório de vendas por período, com exportação CSV/PDF. */
export function AdminRelatorios() {
  const [de, setDe] = useState(inicioDoMes);
  const [ate, setAte] = useState(hoje);
  const qs = `de=${de}&ate=${ate}`;
  const { data: r, error } = useQuery({ queryKey: ['relatorio', de, ate], queryFn: () => api<RelatorioVendas>(`/relatorios/vendas?${qs}`), enabled: de <= ate });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Relatório de vendas</h1>
      <div className="cartao flex flex-wrap items-end gap-3 p-4">
        <label className="space-y-1"><span className="rotulo">De</span><input type="date" className="campo" value={de} onChange={(e) => setDe(e.target.value)} /></label>
        <label className="space-y-1"><span className="rotulo">Até</span><input type="date" className="campo" value={ate} onChange={(e) => setAte(e.target.value)} /></label>
        <div className="flex-1" />
        <button className="btn-secundario" onClick={() => baixar(`/relatorios/vendas?${qs}&formato=csv`, `vendas_${de}_${ate}.csv`)}>Exportar CSV</button>
        <button className="btn-secundario" onClick={() => baixar(`/relatorios/vendas?${qs}&formato=pdf`, `vendas_${de}_${ate}.pdf`)}>Exportar PDF</button>
      </div>
      {error && <p className="text-red-700">{(error as Error).message}</p>}
      {r && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ['Faturamento', reais(r.totalCentavos)],
              ['Pedidos pagos', String(r.pedidos)],
              ['Ticket médio', reais(r.ticketMedioCentavos)],
            ].map(([t, v]) => (
              <div key={t} className="cartao p-4">
                <p className="rotulo">{t}</p>
                <p className="text-2xl font-black">{v}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Tabela titulo="Por produto" cabecalho={['Produto', 'Qtd.', 'Total']} linhas={r.porProduto.map((p) => [p.produto, String(p.quantidade), reais(p.totalCentavos)])} />
            <div className="space-y-4">
              <Tabela titulo="Por dia" cabecalho={['Dia', 'Pedidos', 'Total']} linhas={r.porDia.map((d) => [d.dia.split('-').reverse().join('/'), String(d.pedidos), reais(d.totalCentavos)])} />
              <Tabela titulo="Por forma de pagamento" cabecalho={['Método', 'Total']} linhas={r.porMetodo.map((m) => [m.metodo === 'PIX' ? 'Pix' : 'Cartão', reais(m.totalCentavos)])} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Tabela({ titulo, cabecalho, linhas }: { titulo: string; cabecalho: string[]; linhas: string[][] }) {
  return (
    <section className="cartao overflow-hidden">
      <h2 className="border-b border-stone-100 p-3 font-bold">{titulo}</h2>
      <table className="w-full text-sm">
        <thead className="bg-stone-50 text-left text-stone-500">
          <tr>{cabecalho.map((c, i) => <th key={c} className={`px-3 py-2 ${i ? 'text-right' : ''}`}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {linhas.length === 0 && <tr><td className="px-3 py-3 text-stone-400" colSpan={cabecalho.length}>Sem vendas no período.</td></tr>}
          {linhas.map((l, i) => (
            <tr key={i} className="border-t border-stone-100">{l.map((c, j) => <td key={j} className={`px-3 py-2 ${j ? 'text-right tabular-nums' : ''}`}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
