import type { Ator } from './tipos.js';

declare global {
  namespace Express {
    interface Request {
      /** Usuário autenticado (preenchido pelo middleware autenticar). */
      ator?: Ator;
      /** Corpo bruto, usado para conferir a assinatura dos webhooks. */
      rawBody?: Buffer;
    }
  }
}
export {};
