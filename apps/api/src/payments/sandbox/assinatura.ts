import { createHmac, timingSafeEqual } from 'node:crypto';

/** HMAC-SHA256: o gateway assina o corpo do webhook com um segredo compartilhado. */
export const assinar = (segredo: string, corpo: Buffer | string) => createHmac('sha256', segredo).update(corpo).digest('hex');

export function assinaturaValida(segredo: string, corpo: Buffer, recebida: unknown) {
  if (typeof recebida !== 'string') return false;
  const esperada = Buffer.from(assinar(segredo, corpo));
  const informada = Buffer.from(recebida);
  return esperada.length === informada.length && timingSafeEqual(esperada, informada);
}
