import nodemailer, { type Transporter } from 'nodemailer';
import { Config } from '../config/Config.js';

export interface MensagemEmail {
  para: string;
  assunto: string;
  texto: string;
  html?: string;
}

/** Abstração de envio de e-mail (DIP): os services dependem desta interface. */
export interface Mailer {
  enviar(msg: MensagemEmail): Promise<void>;
}

/** Envia por SMTP (Mailpit no desenvolvimento, provedor real em produção). */
export class SmtpMailer implements Mailer {
  private transporter: Transporter;
  constructor(smtpUrl: string, private readonly remetente: string) {
    this.transporter = nodemailer.createTransport(smtpUrl);
  }
  async enviar(msg: MensagemEmail) {
    await this.transporter.sendMail({ from: this.remetente, to: msg.para, subject: msg.assunto, text: msg.texto, html: msg.html });
  }
}

/** Sem SMTP configurado: mostra o e-mail no console (útil para a demonstração). */
export class ConsoleMailer implements Mailer {
  async enviar(msg: MensagemEmail) {
    console.info(`\n📧 E-mail para ${msg.para}\n   Assunto: ${msg.assunto}\n   ${msg.texto.replace(/\n/g, '\n   ')}\n`);
  }
}

/** Guarda os e-mails em memória (testes automatizados). */
export class MemoriaMailer implements Mailer {
  readonly enviados: MensagemEmail[] = [];
  async enviar(msg: MensagemEmail) {
    this.enviados.push(msg);
  }
}

export function criarMailer(config = Config.get()): Mailer {
  if (config.ambiente === 'test') return new MemoriaMailer();
  return config.smtpUrl ? new SmtpMailer(config.smtpUrl, config.emailRemetente) : new ConsoleMailer();
}
