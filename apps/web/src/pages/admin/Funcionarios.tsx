import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ErroApi } from '../../lib/api';
import { useAuth } from '../../auth/AuthContext';
import { Aviso } from '../../components/Aviso';
import type { Usuario } from '../../lib/tipos';

/** RF17 — o administrador cadastra e desativa funcionários (atendente ou admin). */
export function AdminFuncionarios() {
  const qc = useQueryClient();
  const { usuario: eu } = useAuth();
  const { data = [] } = useQuery({ queryKey: ['funcionarios'], queryFn: () => api<Usuario[]>('/funcionarios') });
  const [form, setForm] = useState({ nome: '', email: '', senha: '', perfil: 'ATENDENTE' as 'ATENDENTE' | 'ADMIN' });
  const [erro, setErro] = useState('');
  const atualizar = () => qc.invalidateQueries({ queryKey: ['funcionarios'] });

  const criar = useMutation({
    mutationFn: () => api('/funcionarios', { corpo: form }),
    onSuccess: () => {
      setForm({ nome: '', email: '', senha: '', perfil: 'ATENDENTE' });
      setErro('');
      atualizar();
    },
    onError: (e) => setErro(e instanceof ErroApi ? e.message : 'Erro'),
  });
  const alterar = useMutation({
    mutationFn: ({ id, d }: { id: string; d: Partial<Pick<Usuario, 'ativo' | 'perfil'>> }) => api(`/funcionarios/${id}`, { metodo: 'PATCH', corpo: d }),
    onSuccess: atualizar,
    onError: (e) => setErro(e instanceof ErroApi ? e.message : 'Erro'),
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    criar.mutate();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Funcionários</h1>
      <Aviso tipo="erro">{erro}</Aviso>
      <form onSubmit={enviar} className="cartao grid gap-3 p-4 sm:grid-cols-5">
        <input className="campo" placeholder="Nome" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} required />
        <input className="campo" placeholder="E-mail" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <input className="campo" placeholder="Senha inicial (8+)" type="password" value={form.senha} onChange={(e) => setForm({ ...form, senha: e.target.value })} required minLength={8} />
        <select className="campo" value={form.perfil} onChange={(e) => setForm({ ...form, perfil: e.target.value as 'ATENDENTE' | 'ADMIN' })}>
          <option value="ATENDENTE">Atendente (cozinha)</option>
          <option value="ADMIN">Administrador</option>
        </select>
        <button className="btn-primario" disabled={criar.isPending}>Cadastrar</button>
      </form>
      <div className="cartao divide-y divide-stone-100">
        {data.map((f) => (
          <div key={f.id} className={`flex flex-wrap items-center gap-3 p-4 ${f.ativo ? '' : 'opacity-50'}`}>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{f.nome} {f.id === eu?.id && <span className="text-xs text-stone-400">(você)</span>}</p>
              <p className="text-sm text-stone-500">{f.email}</p>
            </div>
            <select className="campo w-auto" value={f.perfil} disabled={f.id === eu?.id} onChange={(e) => alterar.mutate({ id: f.id, d: { perfil: e.target.value as 'ATENDENTE' | 'ADMIN' } })}>
              <option value="ATENDENTE">Atendente</option>
              <option value="ADMIN">Administrador</option>
            </select>
            <button className={f.ativo ? 'btn-perigo' : 'btn-secundario'} disabled={f.id === eu?.id} onClick={() => alterar.mutate({ id: f.id, d: { ativo: !f.ativo } })}>
              {f.ativo ? 'Desativar' : 'Reativar'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
