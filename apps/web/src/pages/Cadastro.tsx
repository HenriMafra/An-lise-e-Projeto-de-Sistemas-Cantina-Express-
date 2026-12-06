import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, ErroApi } from '../lib/api';
import { Aviso } from '../components/Aviso';

/** RF01 — cadastro com e-mail institucional; a conta é ativada pelo link enviado. */
export function Cadastro() {
  const [dados, setDados] = useState({ nome: '', email: '', senha: '' });
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    try {
      await api('/auth/cadastro', { corpo: dados });
      setOk(true);
    } catch (err) {
      setErro(err instanceof ErroApi ? err.message : 'Falha no cadastro');
    }
  }

  if (ok)
    return (
      <div className="cartao mx-auto max-w-sm space-y-3 p-6">
        <h1 className="text-xl font-bold">Quase lá! 📧</h1>
        <p>Enviamos um link de confirmação para <strong>{dados.email}</strong>. Abra o e-mail e clique no link para ativar a conta.</p>
        <Link to="/entrar" className="btn-primario w-full">Ir para o login</Link>
      </div>
    );

  return (
    <form onSubmit={enviar} className="cartao mx-auto max-w-sm space-y-4 p-6">
      <h1 className="text-xl font-bold">Criar conta</h1>
      <Aviso tipo="erro">{erro}</Aviso>
      <div>
        <label className="rotulo" htmlFor="nome">Nome</label>
        <input id="nome" className="campo" required value={dados.nome} onChange={(e) => setDados({ ...dados, nome: e.target.value })} />
      </div>
      <div>
        <label className="rotulo" htmlFor="email">E-mail institucional</label>
        <input id="email" className="campo" type="email" placeholder="voce@sempreceub.com" required value={dados.email} onChange={(e) => setDados({ ...dados, email: e.target.value })} />
      </div>
      <div>
        <label className="rotulo" htmlFor="senha">Senha (mín. 8 caracteres)</label>
        <input id="senha" className="campo" type="password" minLength={8} required value={dados.senha} onChange={(e) => setDados({ ...dados, senha: e.target.value })} />
      </div>
      <button className="btn-primario w-full">Cadastrar</button>
    </form>
  );
}
