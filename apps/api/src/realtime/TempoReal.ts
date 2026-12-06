import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { Container } from '../container.js';

/**
 * Tempo real via WebSocket (Socket.IO) — ADR-01, RF06, RF09.
 *
 * É mais um OUVINTE do EventBus (Observer): o PedidoService não sabe que existe WebSocket.
 * Salas: "usuario:<id>" (o cliente recebe os próprios pedidos) e "cozinha" (equipe).
 * Escala horizontal: com várias instâncias, usa-se o adaptador Redis do Socket.IO.
 */
export function ligarTempoReal(http: HttpServer, c: Container) {
  const io = new Server(http, { cors: { origin: c.config.webUrl }, path: '/socket.io' });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) return next(); // visitante: só recebe eventos públicos (cardápio)
    try {
      const p = c.auth.verificarToken(token);
      socket.data.usuario = { id: p.sub, perfil: p.perfil };
      next();
    } catch {
      next(new Error('token inválido'));
    }
  });

  io.on('connection', (socket) => {
    const u = socket.data.usuario as { id: string; perfil: string } | undefined;
    if (!u) return;
    socket.join(`usuario:${u.id}`);
    if (u.perfil === 'ATENDENTE' || u.perfil === 'ADMIN') socket.join('cozinha');
  });

  c.eventos.on('pedido.status_alterado', (e) => {
    io.to(`usuario:${e.usuarioId}`).emit('pedido:atualizado', e);
    io.to('cozinha').emit('fila:atualizada', e);
  });
  c.eventos.on('cardapio.alterado', (e) => {
    io.emit('cardapio:alterado', e);
  });

  /** Informa se o usuário está com o site aberto agora (usado pelo push na Entrega 4). */
  const estaConectado = async (usuarioId: string) => (await io.in(`usuario:${usuarioId}`).fetchSockets()).length > 0;
  const enviarAoUsuario = (usuarioId: string, evento: string, dados: unknown) => io.to(`usuario:${usuarioId}`).emit(evento, dados);

  return { io, estaConectado, enviarAoUsuario };
}
