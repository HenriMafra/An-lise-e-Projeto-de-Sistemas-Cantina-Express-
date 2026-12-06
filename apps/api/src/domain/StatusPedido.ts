import type { StatusPedido } from '../generated/prisma/client.js';
import { ConflitoError } from '../shared/erros.js';

/**
 * MÁQUINA DE ESTADOS do pedido (RF06). É a única fonte de verdade sobre quais
 * mudanças de status são permitidas — ver o diagrama de estados do documento de arquitetura (Semana 2).
 *
 *   AGUARDANDO_PAGAMENTO → PAGO → EM_PREPARO → PRONTO → RETIRADO
 *          ↓                 ↓        ↓          ↓
 *       CANCELADO        CANCELADO CANCELADO  NAO_RETIRADO (fim do turno)
 */
export const TRANSICOES: Record<StatusPedido, StatusPedido[]> = {
  AGUARDANDO_PAGAMENTO: ['PAGO', 'CANCELADO'],
  PAGO: ['EM_PREPARO', 'CANCELADO'],
  EM_PREPARO: ['PRONTO', 'CANCELADO'],
  PRONTO: ['RETIRADO', 'NAO_RETIRADO'],
  RETIRADO: [],
  CANCELADO: [],
  NAO_RETIRADO: [],
};

/** Pedidos "em aberto": ocupam código de retirada. */
export const STATUS_ABERTOS: StatusPedido[] = ['AGUARDANDO_PAGAMENTO', 'PAGO', 'EM_PREPARO', 'PRONTO'];
/** Pedidos que a cozinha vê na fila (RF05: só depois de pago). */
export const STATUS_FILA: StatusPedido[] = ['PAGO', 'EM_PREPARO', 'PRONTO'];

export const ROTULOS: Record<StatusPedido, string> = {
  AGUARDANDO_PAGAMENTO: 'Aguardando pagamento',
  PAGO: 'Pago',
  EM_PREPARO: 'Em preparo',
  PRONTO: 'Pronto',
  RETIRADO: 'Retirado',
  CANCELADO: 'Cancelado',
  NAO_RETIRADO: 'Não retirado',
};

export function podeTransicionar(de: StatusPedido, para: StatusPedido) {
  return TRANSICOES[de].includes(para);
}

export function garantirTransicao(de: StatusPedido, para: StatusPedido) {
  if (!podeTransicionar(de, para)) {
    throw new ConflitoError(`Não é possível mudar o pedido de "${ROTULOS[de]}" para "${ROTULOS[para]}"`);
  }
}

/** RN03 / RF08: o cliente só cancela antes de o pedido entrar em preparo. */
export function clientePodeCancelar(status: StatusPedido) {
  return status === 'AGUARDANDO_PAGAMENTO' || status === 'PAGO';
}

/** RF16: a cantina cancela pedido pago que não pode ser atendido (pago ou em preparo). */
export function cantinaPodeCancelar(status: StatusPedido) {
  return status === 'PAGO' || status === 'EM_PREPARO';
}
