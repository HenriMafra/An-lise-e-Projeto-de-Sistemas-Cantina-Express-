import type { CanalNotificacao } from '../generated/prisma/client.js';
import type { Destinatario, Notificador } from './Notificador.js';

/**
 * PADRÃO FACTORY — escolhe o notificador pelo canal preferido do usuário.
 * RF07: "sem push disponível, vai por e-mail" → a fábrica devolve o canal de reserva.
 * OCP (RNF08): novo canal = nova classe + registro, sem mudar quem notifica.
 */
export class NotificadorFactory {
  private registro = new Map<string, Notificador>();

  constructor(private readonly reserva: CanalNotificacao = 'EMAIL') {}

  registrar(n: Notificador) {
    this.registro.set(n.canal, n);
    return this;
  }

  async criarPara(preferido: CanalNotificacao, d: Destinatario): Promise<Notificador> {
    const escolhido = this.registro.get(preferido);
    if (escolhido && (await escolhido.disponivelPara(d))) return escolhido;
    const reserva = this.registro.get(this.reserva);
    if (!reserva) throw new Error('Canal de notificação de reserva não registrado');
    return reserva;
  }
}
