import { randomInt } from 'node:crypto';
import type { Db } from '../database/Database.js';
import type { Eventos } from '../events/eventos.js';
import type { Relogio } from '../domain/Relogio.js';
import type { MetodoPagamento, Pagamento, Pedido, StatusPedido } from '../generated/prisma/client.js';
import type { CalculadoraPreco, ItemSolicitado } from './CalculadoraPreco.js';
import type { TurnoService } from './TurnoService.js';
import type { PagamentoFactory } from '../payments/PagamentoFactory.js';
import type { EventoPagamento } from '../payments/GatewayPagamento.js';
import type { Ator } from '../shared/tipos.js';
import { fimDoTurno } from '../domain/JanelasRetirada.js';
import { cantinaPodeCancelar, clientePodeCancelar, garantirTransicao, STATUS_ABERTOS, STATUS_FILA } from '../domain/StatusPedido.js';
import { ConflitoError, NaoEncontradoError, RegraNegocioError } from '../shared/erros.js';

export const INCLUDE_PEDIDO = {
  itens: { include: { adicionais: true } },
  pagamentos: { orderBy: { criadoEm: 'desc' as const } },
  usuario: { select: { nome: true } },
  turno: { select: { nome: true, fim: true } },
};

/**
 * Casos de uso do pedido: criar, pagar, confirmar pagamento, cancelar, preparar e retirar.
 * Depende de ABSTRAÇÕES (PagamentoFactory → GatewayPagamento, Relogio, EventBus): não
 * sabe se o pagamento é Pix ou cartão nem quem reage aos eventos (DIP).
 */
export class PedidoService {
  constructor(
    private readonly db: Db,
    private readonly eventos: Eventos,
    private readonly calculadora: CalculadoraPreco,
    private readonly turnos: TurnoService,
    private readonly pagamentos: PagamentoFactory,
    private readonly relogio: Relogio,
    private readonly minutosParaPagar = 10,
  ) {}

  // ─────────────── Criação (RF03, RF04, RN01, RN05, RN06) ───────────────

  async criar(ator: Ator, dados: { itens: ItemSolicitado[]; retiradaEm: string }) {
    const instante = new Date(dados.retiradaEm).getTime();
    const janela = (await this.turnos.janelas()).find((j) => j.inicio.getTime() === instante);
    if (!janela) throw new RegraNegocioError('Horário de retirada indisponível. Escolha outro horário.', 'HORARIO_INDISPONIVEL');

    // Preço calculado AGORA, no servidor, e copiado para o pedido (RN05).
    const cotacao = await this.calculadora.cotar(dados.itens);
    if (cotacao.indisponiveis.length) {
      throw new RegraNegocioError(cotacao.indisponiveis.map((i) => i.motivo).join('; '), 'ITEM_INDISPONIVEL');
    }

    const agora = this.relogio.agora();
    for (let tentativa = 1; ; tentativa++) {
      try {
        const pedido = await this.db.$transaction(async (tx) => {
          // Trava a linha do turno: dois clientes pedindo ao mesmo tempo não "furam" a capacidade (RN01).
          await tx.$queryRaw`SELECT id FROM turno WHERE id = ${janela.turnoId} FOR UPDATE`;
          const ocupadas = await tx.pedido.count({ where: { retiradaEm: janela.inicio, status: { not: 'CANCELADO' } } });
          if (ocupadas >= janela.capacidade) throw new ConflitoError('Esse horário acabou de lotar. Escolha outro.');

          return tx.pedido.create({
            data: {
              usuarioId: ator.id,
              turnoId: janela.turnoId,
              retiradaEm: janela.inicio,
              totalCentavos: cotacao.totalCentavos,
              codigoRetirada: await this.gerarCodigo(tx),
              expiraEm: new Date(agora.getTime() + this.minutosParaPagar * 60_000),
              itens: {
                create: cotacao.itens.map((i) => ({
                  produtoId: i.produtoId,
                  nomeProduto: i.nome,
                  quantidade: i.quantidade,
                  precoUnitarioCentavos: i.precoUnitarioCentavos,
                  adicionais: { create: i.adicionais.map((a) => ({ adicionalId: a.id, nome: a.nome, precoCentavos: a.precoCentavos })) },
                })),
              },
            },
            include: INCLUDE_PEDIDO,
          });
        });
        this.publicar(pedido, null, 'AGUARDANDO_PAGAMENTO', ator.id);
        return pedido;
      } catch (e) {
        // Dois pedidos sortearam o mesmo código ao mesmo tempo → o índice único barrou; tenta de novo.
        if ((e as { code?: string }).code === 'P2002' && tentativa < 5) continue;
        throw e;
      }
    }
  }

  /** RF10: código de 4 dígitos que não se repete entre pedidos em aberto (índice único parcial no banco). */
  private async gerarCodigo(tx: Pick<Db, 'pedido'>) {
    const emUso = new Set(
      (await tx.pedido.findMany({ where: { status: { in: STATUS_ABERTOS } }, select: { codigoRetirada: true } })).map((p) => p.codigoRetirada),
    );
    if (emUso.size >= 9000) throw new ConflitoError('Sem códigos de retirada disponíveis');
    let codigo: string;
    do codigo = String(randomInt(1000, 10000));
    while (emUso.has(codigo));
    return codigo;
  }

  // ─────────────── Pagamento (RF05, RNF11, RN07) ───────────────

  async pagar(ator: Ator, pedidoId: string, dados: { metodo: MetodoPagamento; cartaoToken?: string }) {
    const pedido = await this.db.pedido.findUnique({ where: { id: pedidoId } });
    if (!pedido || pedido.usuarioId !== ator.id) throw new NaoEncontradoError('Pedido');
    if (pedido.status !== 'AGUARDANDO_PAGAMENTO') throw new ConflitoError('Este pedido não está aguardando pagamento');
    if (pedido.expiraEm <= this.relogio.agora()) throw new RegraNegocioError('O prazo de 10 minutos para pagar terminou', 'PRAZO_EXPIRADO');

    // Factory escolhe o adapter; se o gateway estiver fora, lança 503 e o pedido continua aguardando (RNF11).
    const gateway = this.pagamentos.criar(dados.metodo);
    const cobranca = await gateway.cobrar({ pedidoId, valorCentavos: pedido.totalCentavos, descricao: `Cantina Express - pedido #${pedido.numero}`, cartaoToken: dados.cartaoToken });

    // Nova tentativa substitui as anteriores ainda pendentes.
    await this.db.pagamento.updateMany({ where: { pedidoId, status: 'PENDENTE' }, data: { status: 'CANCELADO' } });
    return this.db.pagamento.create({
      data: { pedidoId, metodo: dados.metodo, valorCentavos: pedido.totalCentavos, referenciaGateway: cobranca.referencia, pixCopiaECola: cobranca.pixCopiaECola },
    });
  }

  /**
   * Chamado pelo webhook. SÓ o gateway confirma pagamento (ADR-02): o pedido vai
   * para a cozinha apenas aqui (RF05). Webhooks podem chegar repetidos → idempotente.
   */
  async processarEventoPagamento(evento: EventoPagamento) {
    const pag = await this.db.pagamento.findUnique({ where: { referenciaGateway: evento.referencia }, include: { pedido: true } });
    if (!pag) return { ignorado: true };

    if (evento.tipo === 'RECUSADO') {
      await this.db.pagamento.updateMany({ where: { id: pag.id, status: 'PENDENTE' }, data: { status: 'RECUSADO' } });
      return { recusado: true };
    }

    const marcado = await this.db.pagamento.updateMany({
      where: { id: pag.id, status: { in: ['PENDENTE', 'RECUSADO', 'CANCELADO'] } },
      data: { status: 'CONFIRMADO', confirmadoEm: this.relogio.agora() },
    });
    if (marcado.count === 0) return { repetido: true };

    if (pag.pedido.status === 'AGUARDANDO_PAGAMENTO') {
      await this.transicionar(pag.pedido, 'PAGO', { atorId: null, extra: { pagoEm: this.relogio.agora() } });
      return { pago: true };
    }
    // RN07: pagamento chegou depois do cancelamento (ou pagamento em dobro) → estorna.
    await this.estornar({ ...pag, status: 'CONFIRMADO' });
    return { estornado: true };
  }

  private async estornar(pag: Pagamento) {
    try {
      await this.pagamentos.criar(pag.metodo).estornar(pag.referenciaGateway, pag.valorCentavos);
    } catch (e) {
      // Gateway fora do ar: o pagamento continua CONFIRMADO e o agendador tenta de novo (reprocessarEstornos).
      console.warn(`[estorno] pagamento ${pag.id} será reprocessado:`, (e as Error).message);
      return false;
    }
    await this.db.pagamento.update({ where: { id: pag.id }, data: { status: 'ESTORNADO', estornadoEm: this.relogio.agora() } });
    this.eventos.emit('pagamento.estornado', { pedidoId: pag.pedidoId, pagamentoId: pag.id, valorCentavos: pag.valorCentavos });
    return true;
  }

  private async encerrarPagamentos(pedidoId: string) {
    await this.db.pagamento.updateMany({ where: { pedidoId, status: 'PENDENTE' }, data: { status: 'CANCELADO' } });
    const confirmados = await this.db.pagamento.findMany({ where: { pedidoId, status: 'CONFIRMADO' } });
    for (const p of confirmados) await this.estornar(p);
  }

  // ─────────────── Cancelamentos (RF08, RF12, RF16, RN02, RN03) ───────────────

  async cancelarPeloCliente(ator: Ator, pedidoId: string) {
    const pedido = await this.buscar(pedidoId);
    if (pedido.usuarioId !== ator.id) throw new NaoEncontradoError('Pedido');
    if (!clientePodeCancelar(pedido.status)) throw new RegraNegocioError('O pedido já está em preparo e não pode mais ser cancelado', 'CANCELAMENTO_NAO_PERMITIDO');
    await this.cancelar(pedido, 'Cancelado pelo cliente', ator.id);
  }

  async cancelarPelaCantina(ator: Ator, pedidoId: string, motivo: string) {
    const pedido = await this.buscar(pedidoId);
    if (!cantinaPodeCancelar(pedido.status)) throw new RegraNegocioError('Só pedidos pagos ou em preparo podem ser cancelados pela cantina', 'CANCELAMENTO_NAO_PERMITIDO');
    await this.cancelar(pedido, motivo, ator.id);
  }

  private async cancelar(pedido: Pedido, motivo: string, atorId: string | null) {
    await this.transicionar(pedido, 'CANCELADO', { atorId, motivo, extra: { motivoCancelamento: motivo, finalizadoEm: this.relogio.agora() } });
    await this.encerrarPagamentos(pedido.id); // estorno integral se já estava pago
  }

  /** RN02: pedido não pago em 10 minutos é cancelado (executado pelo agendador). */
  async expirarNaoPagos() {
    const vencidos = await this.db.pedido.findMany({ where: { status: 'AGUARDANDO_PAGAMENTO', expiraEm: { lte: this.relogio.agora() } } });
    for (const p of vencidos) await this.cancelar(p, 'Pagamento não confirmado em 10 minutos', null).catch(() => {});
    return vencidos.length;
  }

  /** RF12: produto esgotou → cobranças em aberto com ele são canceladas. */
  async cancelarAbertosComProduto(produtoId: string, nomeProduto: string) {
    const pedidos = await this.db.pedido.findMany({ where: { status: 'AGUARDANDO_PAGAMENTO', itens: { some: { produtoId } } } });
    for (const p of pedidos) await this.cancelar(p, `${nomeProduto} esgotou antes da confirmação do pagamento`, null).catch(() => {});
    return pedidos.length;
  }

  /** Tenta de novo os estornos que falharam porque o gateway estava fora do ar. */
  async reprocessarEstornos() {
    const pendentes = await this.db.pagamento.findMany({ where: { status: 'CONFIRMADO', pedido: { status: 'CANCELADO' } } });
    for (const p of pendentes) await this.estornar(p);
    return pendentes.length;
  }

  /**
   * RN04: pedido PRONTO não retirado até o fim do turno vira NAO_RETIRADO, sem estorno
   * (o cliente foi avisado antes de pagar). Executado pelo agendador.
   */
  async marcarNaoRetirados() {
    const prontos = await this.db.pedido.findMany({ where: { status: 'PRONTO' }, include: { turno: true } });
    const agora = this.relogio.agora();
    let n = 0;
    for (const p of prontos) {
      if (fimDoTurno(p.retiradaEm, p.turno.fim) > agora) continue;
      await this.transicionar(p, 'NAO_RETIRADO', { atorId: null, motivo: 'Fim do turno', extra: { finalizadoEm: agora } }).catch(() => {});
      n++;
    }
    return n;
  }

  /**
   * RF14: "Repetir" monta o carrinho com os itens e adicionais AINDA disponíveis,
   * aos preços ATUAIS (recalculados pela CalculadoraPreco, não os do pedido antigo).
   */
  async repetir(ator: Ator, pedidoId: string) {
    const pedido = await this.detalhar(ator, pedidoId);
    const produtos = await this.db.produto.findMany({
      where: { id: { in: pedido.itens.map((i) => i.produtoId) } },
      include: { adicionais: { include: { adicional: true } } },
    });
    const avisos: string[] = [];
    const itens: ItemSolicitado[] = [];
    for (const item of pedido.itens) {
      const produto = produtos.find((p) => p.id === item.produtoId);
      if (!produto || !produto.ativo || produto.esgotado) {
        avisos.push(`${item.nomeProduto} não está disponível agora`);
        continue;
      }
      const permitidos = new Set(produto.adicionais.filter((pa) => pa.adicional.ativo).map((pa) => pa.adicionalId));
      const mantidos = item.adicionais.map((a) => a.adicionalId).filter((id) => permitidos.has(id));
      if (mantidos.length < item.adicionais.length) avisos.push(`Alguns adicionais de ${item.nomeProduto} saíram do cardápio`);
      itens.push({ produtoId: item.produtoId, quantidade: item.quantidade, adicionais: mantidos });
    }
    const cotacao = itens.length ? await this.calculadora.cotar(itens) : { itens: [], indisponiveis: [], totalCentavos: 0 };
    return { ...cotacao, avisos };
  }

  // ─────────────── Cozinha (RF09, RF10) ───────────────

  fila() {
    return this.db.pedido.findMany({ where: { status: { in: STATUS_FILA } }, orderBy: [{ retiradaEm: 'asc' }, { pagoEm: 'asc' }], include: INCLUDE_PEDIDO });
  }

  async avancar(ator: Ator, pedidoId: string, para: 'EM_PREPARO' | 'PRONTO') {
    const pedido = await this.buscar(pedidoId);
    await this.transicionar(pedido, para, { atorId: ator.id, extra: para === 'PRONTO' ? { prontoEm: this.relogio.agora() } : {} });
  }

  async confirmarRetirada(ator: Ator, pedidoId: string, codigo: string) {
    const pedido = await this.buscar(pedidoId);
    if (pedido.status !== 'PRONTO') throw new ConflitoError('O pedido ainda não está pronto');
    if (pedido.codigoRetirada !== codigo) throw new RegraNegocioError('Código de retirada incorreto', 'CODIGO_INCORRETO');
    await this.transicionar(pedido, 'RETIRADO', { atorId: ator.id, extra: { finalizadoEm: this.relogio.agora() } });
  }

  // ─────────────── Consultas (RF06) ───────────────

  async detalhar(ator: Ator, pedidoId: string) {
    const pedido = await this.db.pedido.findUnique({ where: { id: pedidoId }, include: INCLUDE_PEDIDO });
    if (!pedido || (ator.perfil === 'CLIENTE' && pedido.usuarioId !== ator.id)) throw new NaoEncontradoError('Pedido');
    return pedido;
  }

  meus(ator: Ator) {
    return this.db.pedido.findMany({ where: { usuarioId: ator.id }, orderBy: { criadoEm: 'desc' }, take: 50, include: INCLUDE_PEDIDO });
  }

  // ─────────────── Máquina de estados ───────────────

  private async buscar(id: string) {
    const pedido = await this.db.pedido.findUnique({ where: { id } });
    if (!pedido) throw new NaoEncontradoError('Pedido');
    return pedido;
  }

  /**
   * Toda mudança de status passa por aqui: valida a transição (máquina de estados) e
   * grava com CONTROLE OTIMISTA — "UPDATE ... WHERE status = <status lido>". Se outra
   * pessoa mudou o pedido no meio do caminho, nada é gravado e devolvemos 409.
   */
  private async transicionar(pedido: Pedido, para: StatusPedido, opcoes: { atorId: string | null; motivo?: string; extra?: Partial<Pedido> }) {
    garantirTransicao(pedido.status, para);
    const r = await this.db.pedido.updateMany({ where: { id: pedido.id, status: pedido.status }, data: { status: para, ...opcoes.extra } });
    if (r.count === 0) throw new ConflitoError('O pedido foi alterado por outra pessoa. Atualize a tela.');
    this.publicar(pedido, pedido.status, para, opcoes.atorId, opcoes.motivo);
  }

  private publicar(pedido: Pick<Pedido, 'id' | 'numero' | 'usuarioId'>, de: StatusPedido | null, para: StatusPedido, atorId: string | null, motivo?: string) {
    this.eventos.emit('pedido.status_alterado', { pedidoId: pedido.id, numero: pedido.numero, usuarioId: pedido.usuarioId, de, para, atorId, motivo });
  }
}
