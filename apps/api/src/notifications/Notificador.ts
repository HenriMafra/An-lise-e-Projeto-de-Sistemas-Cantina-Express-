import type { CanalNotificacao } from '../generated/prisma/client.js';
import type { Mailer } from './Mailer.js';

export interface Destinatario {
  id: string;
  nome: string;
  email: string;
}

export interface Mensagem {
  titulo: string;
  texto: string;
  link?: string;
}

/**
 * ISP: interface mínima — quem notifica só precisa saber "enviar".
 * Cada canal (e-mail, push, futuramente WhatsApp/SMS) é uma implementação.
 */
export interface Notificador {
  readonly canal: CanalNotificacao;
  /** Este canal consegue alcançar o usuário agora? */
  disponivelPara(d: Destinatario): Promise<boolean>;
  enviar(d: Destinatario, m: Mensagem): Promise<void>;
}

export class EmailNotificador implements Notificador {
  readonly canal = 'EMAIL' as const;
  constructor(private readonly mailer: Mailer) {}
  async disponivelPara() {
    return true;
  }
  async enviar(d: Destinatario, m: Mensagem) {
    await this.mailer.enviar({
      para: d.email,
      assunto: `${m.titulo} — Cantina Express`,
      texto: `Olá, ${d.nome}!\n\n${m.texto}${m.link ? `\n\n${m.link}` : ''}`,
      html: `<p>Olá, ${d.nome}!</p><p>${m.texto}</p>${m.link ? `<p><a href="${m.link}">Ver pedido</a></p>` : ''}`,
    });
  }
}

/** Ponte para o canal de push (implementada pela camada de tempo real, ver TempoReal.ts). */
export interface CanalPush {
  estaConectado(usuarioId: string): Promise<boolean>;
  enviar(usuarioId: string, m: Mensagem): void;
}

/**
 * Push no navegador: entregue pela conexão WebSocket aberta e exibido como
 * notificação do sistema (Notification API). Só está "disponível" se o usuário
 * estiver com o site aberto — senão, a Factory cai para o e-mail (RF07).
 * Evolução: Web Push com service worker (VAPID) para avisar com o site fechado.
 */
export class PushNotificador implements Notificador {
  readonly canal = 'PUSH' as const;
  constructor(private readonly push: () => CanalPush | undefined) {}
  async disponivelPara(d: Destinatario) {
    return (await this.push()?.estaConectado(d.id)) ?? false;
  }
  async enviar(d: Destinatario, m: Mensagem) {
    this.push()?.enviar(d.id, m);
  }
}
