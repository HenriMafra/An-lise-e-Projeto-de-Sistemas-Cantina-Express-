import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ErroApi } from '../../lib/api';
import { Aviso } from '../../components/Aviso';

interface Turno {
  id: string;
  nome: string;
  inicio: string;
  fim: string;
  capacidadePorJanela: number;
  diasSemana: number[];
  ativo: boolean;
}
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** RF15 — turnos, horários e capacidade por janela de 10 min. Mudanças valem para pedidos novos. */
export function AdminTurnos() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['turnos'], queryFn: () => api<Turno[]>('/turnos') });
  const [erro, setErro] = useState('');
  const [novo, setNovo] = useState({ nome: '', inicio: '07:00', fim: '12:00', capacidadePorJanela: 20 });

  const salvar = async (fn: () => Promise<unknown>) => {
    setErro('');
    try {
      await fn();
      qc.invalidateQueries({ queryKey: ['turnos'] });
      qc.invalidateQueries({ queryKey: ['horarios'] });
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Erro');
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Turnos e capacidade</h1>
      <Aviso>Cada turno é dividido em janelas de retirada de 10 minutos. A capacidade é o máximo de pedidos por janela (RN01).</Aviso>
      <Aviso tipo="erro">{erro}</Aviso>
      <div className="grid gap-3 md:grid-cols-2">
        {data?.map((t) => (
          <LinhaTurno key={t.id} turno={t} salvar={(d) => salvar(() => api(`/turnos/${t.id}`, { metodo: 'PUT', corpo: d }))} />
        ))}
      </div>
      <form
        className="cartao flex flex-wrap items-end gap-2 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          salvar(() => api('/turnos', { corpo: { ...novo, diasSemana: [1, 2, 3, 4, 5, 6] } }));
        }}
      >
        <input className="campo w-40" placeholder="Nome do turno" required value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
        <input className="campo w-28" type="time" value={novo.inicio} onChange={(e) => setNovo({ ...novo, inicio: e.target.value })} />
        <input className="campo w-28" type="time" value={novo.fim} onChange={(e) => setNovo({ ...novo, fim: e.target.value })} />
        <input className="campo w-24" type="number" min={1} value={novo.capacidadePorJanela} onChange={(e) => setNovo({ ...novo, capacidadePorJanela: Number(e.target.value) })} />
        <button className="btn-primario">Adicionar turno</button>
      </form>
    </div>
  );
}

function LinhaTurno({ turno, salvar }: { turno: Turno; salvar(d: Partial<Turno>): void }) {
  const [t, setT] = useState(turno);
  return (
    <div className={`cartao space-y-3 p-4 ${t.ativo ? '' : 'opacity-60'}`}>
      <div className="flex items-center justify-between">
        <input className="campo w-40 font-semibold" value={t.nome} onChange={(e) => setT({ ...t, nome: e.target.value })} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-orange-600" checked={t.ativo} onChange={(e) => setT({ ...t, ativo: e.target.checked })} /> Ativo
        </label>
      </div>
      <div className="grid grid-cols-3 gap-2 text-sm">
        <label>Início<input className="campo" type="time" value={t.inicio} onChange={(e) => setT({ ...t, inicio: e.target.value })} /></label>
        <label>Fim<input className="campo" type="time" value={t.fim} onChange={(e) => setT({ ...t, fim: e.target.value })} /></label>
        <label>Pedidos/janela<input className="campo" type="number" min={1} value={t.capacidadePorJanela} onChange={(e) => setT({ ...t, capacidadePorJanela: Number(e.target.value) })} /></label>
      </div>
      <div className="flex flex-wrap gap-1">
        {DIAS.map((d, i) => (
          <button
            key={d}
            type="button"
            onClick={() => setT({ ...t, diasSemana: t.diasSemana.includes(i) ? t.diasSemana.filter((x) => x !== i) : [...t.diasSemana, i].sort() })}
            className={`rounded-lg px-2 py-1 text-xs ${t.diasSemana.includes(i) ? 'bg-marca text-white' : 'bg-stone-100'}`}
          >
            {d}
          </button>
        ))}
      </div>
      <button className="btn-secundario w-full py-2" onClick={() => salvar({ nome: t.nome, inicio: t.inicio, fim: t.fim, capacidadePorJanela: t.capacidadePorJanela, diasSemana: t.diasSemana, ativo: t.ativo })}>
        Salvar
      </button>
    </div>
  );
}
