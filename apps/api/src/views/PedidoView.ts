import type { Prisma } from '../generated/prisma/client.js';
import type { INCLUDE_PEDIDO } from '../services/PedidoService.js';
import { clientePodeCancelar, ROTULOS } from '../domain/StatusPedido.js';

type PedidoCompleto = Prisma.PedidoGetPayload<{ include: typeof INCLUDE_PEDIDO }>;

/**
 * VIEW (MVC) do pedido. Duas visões do mesmo dado:
 *  - cliente: vê o código de retirada e se pode cancelar (RF08);
 *  - cozinha: NÃO vê o código — quem confirma a retirada precisa ouvi-lo do cliente (RF10).
 */
export const PedidoView = {
  base(p: PedidoCompleto) {
    return {
      id: p.id,
      numero: p.numero,
      status: p.status,
      statusRotulo: ROTULOS[p.status],
      totalCentavos: p.totalCentavos,
      retiradaEm: p.retiradaEm.toISOString(),
      turno: p.turno.nome,
      criadoEm: p.criadoEm.toISOString(),
      pagoEm: p.pagoEm?.toISOString() ?? null,
      prontoEm: p.prontoEm?.toISOString() ?? null,
      motivoCancelamento: p.motivoCancelamento,
      itens: p.itens.map((i) => ({
        produtoId: i.produtoId,
        nome: i.nomeProduto,
        quantidade: i.quantidade,
        precoUnitarioCentavos: i.precoUnitarioCentavos,
        adicionais: i.adicionais.map((a) => ({ id: a.adicionalId, nome: a.nome, precoCentavos: a.precoCentavos })),
      })),
    };
  },

  paraCliente(p: PedidoCompleto) {
    const pendente = p.pagamentos.find((pg) => pg.status === 'PENDENTE');
    const ultimo = p.pagamentos[0];
    return {
      ...PedidoView.base(p),
      codigoRetirada: p.codigoRetirada,
      expiraEm: p.expiraEm.toISOString(),
      podeCancelar: clientePodeCancelar(p.status),
      pagamento: ultimo ? { metodo: ultimo.metodo, status: ultimo.status, pixCopiaECola: pendente?.pixCopiaECola ?? null, referencia: pendente?.referenciaGateway ?? null } : null,
      estornado: p.pagamentos.some((pg) => pg.status === 'ESTORNADO'),
    };
  },

  paraCozinha(p: PedidoCompleto) {
    return { ...PedidoView.base(p), cliente: p.usuario.nome.split(' ')[0] };
  },
};
