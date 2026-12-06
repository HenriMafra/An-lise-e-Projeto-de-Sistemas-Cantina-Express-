import { useState } from 'react';
import { Link } from 'react-router';
import { useTempoReal } from '../lib/tempoReal';

interface Notificacao {
  titulo: string;
  texto: string;
  link?: string;
}

/**
 * Canal "push" (RF07): a API envia pelo WebSocket; mostramos um aviso na tela e,
 * se o usuário permitiu, uma notificação do sistema operacional.
 */
export function Notificacoes({ usuarioId }: { usuarioId?: string }) {
  const [lista, setLista] = useState<(Notificacao & { id: number })[]>([]);
  useTempoReal(
    {
      notificacao: (dados) => {
        const n = dados as Notificacao;
        const id = Date.now();
        setLista((l) => [...l, { ...n, id }]);
        setTimeout(() => setLista((l) => l.filter((x) => x.id !== id)), 10_000);
        if ('Notification' in window && Notification.permission === 'granted') new Notification(n.titulo, { body: n.texto });
      },
    },
    [usuarioId],
  );
  return (
    <div className="fixed bottom-4 right-4 z-40 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {lista.map((n) => (
        <div key={n.id} className="cartao border-l-4 border-l-marca p-4 shadow-lg">
          <p className="font-bold">🔔 {n.titulo}</p>
          <p className="text-sm text-stone-600">{n.texto}</p>
          {n.link && (
            <Link className="text-sm font-semibold text-marca" to={new URL(n.link).pathname} onClick={() => setLista((l) => l.filter((x) => x.id !== n.id))}>
              Ver pedido →
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}
