import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { Aviso } from '../components/Aviso';
import { ErroApi } from '../lib/api';

const destinoPorPerfil = { CLIENTE: '/', ATENDENTE: '/cozinha', ADMIN: '/admin/produtos' } as const;

export function Entrar() {
  const { entrar } = useAuth();
  const navegar = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const confirmado = params.get('confirmado');

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      const u = await entrar(email, senha);
      navegar(params.get('voltar') ?? destinoPorPerfil[u.perfil]);
    } catch (err) {
      setErro(err instanceof ErroApi ? err.message : 'Falha ao entrar');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="cartao mx-auto max-w-sm space-y-4 p-6">
      <h1 className="text-xl font-bold">Entrar</h1>
      {confirmado === '1' && <Aviso tipo="sucesso">E-mail confirmado! Agora é só entrar.</Aviso>}
      {confirmado === '0' && <Aviso tipo="erro">Link de confirmação inválido ou expirado.</Aviso>}
      <Aviso tipo="erro">{erro}</Aviso>
      <div>
        <label className="rotulo" htmlFor="email">E-mail</label>
        <input id="email" className="campo" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <label className="rotulo" htmlFor="senha">Senha</label>
        <input id="senha" className="campo" type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
      </div>
      <button className="btn-primario w-full" disabled={enviando}>
        {enviando ? 'Entrando…' : 'Entrar'}
      </button>
      <p className="text-center text-sm text-stone-600">
        Primeira vez? <Link to="/cadastro" className="font-semibold text-marca">Crie sua conta</Link>
      </p>
    </form>
  );
}
