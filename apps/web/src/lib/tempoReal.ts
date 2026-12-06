import { useEffect } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { tokenStorage } from './api';

/**
 * Conexão WebSocket (Socket.IO) com a API. Quando chega um evento, o front
 * invalida as consultas afetadas e o TanStack Query busca os dados de novo:
 * a tela atualiza sozinha, sem recarregar (RF06, RF09).
 */
let socket: Socket | null = null;
let tokenAtual: string | null = null;

export function conectar() {
  const token = tokenStorage.get();
  if (socket && token === tokenAtual) return socket;
  socket?.disconnect();
  tokenAtual = token;
  socket = io({ path: '/socket.io', auth: token ? { token } : {}, transports: ['websocket', 'polling'] });
  return socket;
}

export function useTempoReal(eventos: Record<string, (dados: unknown) => void>, deps: unknown[] = []) {
  useEffect(() => {
    const s = conectar();
    for (const [nome, fn] of Object.entries(eventos)) s.on(nome, fn);
    return () => {
      for (const [nome, fn] of Object.entries(eventos)) s.off(nome, fn);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Liga os eventos globais: cardápio alterado e pedidos do usuário. */
export function useEventosGlobais(usuarioId: string | undefined) {
  const qc = useQueryClient();
  useTempoReal(
    {
      'cardapio:alterado': () => {
        qc.invalidateQueries({ queryKey: ['cardapio'] });
        qc.invalidateQueries({ queryKey: ['cotacao'] });
      },
      'pedido:atualizado': () => qc.invalidateQueries({ queryKey: ['pedidos'] }),
      'fila:atualizada': () => qc.invalidateQueries({ queryKey: ['fila'] }),
    },
    [usuarioId],
  );
}
