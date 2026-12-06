import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { api, ErroApi } from '../lib/api';
import { baixar } from '../lib/download';
import { Aviso } from '../components/Aviso';

/** Preferência de notificação (RF07) e direitos do titular pela LGPD (RNF07). */
export function Conta() {
  const { usuario, recarregar, sair } = useAuth();
  const navegar = useNavigate();
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'sucesso'; texto: string } | null>(null);
  if (!usuario) return null;

  async function canal(c: 'EMAIL' | 'PUSH') {
    if (c === 'PUSH' && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
    await api('/conta/preferencias', { metodo: 'PATCH', corpo: { canalNotificacao: c } });
    await recarregar();
    setMsg({ tipo: 'sucesso', texto: 'Preferência salva.' });
  }

  async function excluir() {
    if (!confirm('Excluir sua conta? Seus dados pessoais serão apagados e isso não pode ser desfeito.')) return;
    try {
      await api('/conta', { metodo: 'DELETE' });
      sair();
      navegar('/');
    } catch (e) {
      setMsg({ tipo: 'erro', texto: e instanceof ErroApi ? e.message : 'Erro' });
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-xl font-bold">Minha conta</h1>
      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      <section className="cartao space-y-1 p-4">
        <p className="font-semibold">{usuario.nome}</p>
        <p className="text-sm text-stone-500">{usuario.email} · {usuario.perfil.toLowerCase()}</p>
      </section>
      <section className="cartao space-y-3 p-4">
        <h2 className="font-bold">Como avisar quando o pedido ficar pronto?</h2>
        <div className="grid grid-cols-2 gap-2">
          {(['EMAIL', 'PUSH'] as const).map((c) => (
            <button key={c} onClick={() => canal(c)} className={`btn ${usuario.canalNotificacao === c ? 'bg-orange-100 text-marca-escura ring-2 ring-marca' : 'border border-stone-300 bg-white'}`}>
              {c === 'EMAIL' ? '📧 E-mail' : '🔔 Notificação no navegador'}
            </button>
          ))}
        </div>
        <p className="text-xs text-stone-500">Notificação no navegador funciona com o site aberto; se não estiver, avisamos por e-mail.</p>
      </section>
      {usuario.perfil === 'CLIENTE' && (
        <section className="cartao space-y-3 p-4">
          <h2 className="font-bold">Seus dados (LGPD)</h2>
          <p className="text-sm text-stone-600">
            Guardamos nome, e-mail e histórico de pedidos. Dados de cartão nunca ficam conosco: só o gateway de pagamento os vê.
          </p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-secundario" onClick={() => baixar('/conta/dados', 'meus-dados.json')}>Baixar meus dados</button>
            <button className="btn-perigo" onClick={excluir}>Excluir minha conta</button>
          </div>
        </section>
      )}
    </div>
  );
}
