import type { Db } from '../database/Database.js';
import type { Relogio } from '../domain/Relogio.js';
import { janelasDoDia, type Janela, type TurnoConfig } from '../domain/JanelasRetirada.js';
import { minutosDoDia } from '../domain/horario.js';
import { ErroValidacao, NaoEncontradoError } from '../shared/erros.js';

export interface DadosTurno {
  nome: string;
  inicio: string;
  fim: string;
  capacidadePorJanela: number;
  diasSemana: number[];
  ativo?: boolean;
}

export interface JanelaDisponivel {
  inicio: string;
  turnoId: string;
  turnoNome: string;
  capacidade: number;
  ocupadas: number;
  vagas: number;
}

/** Turnos, capacidade e janelas de retirada (RF04, RF15, RN01, RN06). */
export class TurnoService {
  /** Os turnos mudam raramente: cache de 30 s, limpo a cada alteração (RF15). */
  private cacheTurnos: { turnos: Promise<TurnoConfig[]>; expira: number } | undefined;

  constructor(
    private readonly db: Db,
    private readonly relogio: Relogio,
    private readonly antecedenciaMin: number,
  ) {}

  limparCache() {
    this.cacheTurnos = undefined;
  }

  listar() {
    return this.db.turno.findMany({ orderBy: { inicio: 'asc' } });
  }

  private validar(d: Partial<DadosTurno>) {
    if (d.inicio && d.fim && minutosDoDia(d.fim) <= minutosDoDia(d.inicio)) throw new ErroValidacao('O fim do turno deve ser depois do início');
  }

  async criar(d: DadosTurno) {
    this.validar(d);
    this.cacheTurnos = undefined;
    return this.db.turno.create({ data: d });
  }

  async atualizar(id: string, d: Partial<DadosTurno>) {
    const atual = await this.db.turno.findUnique({ where: { id } });
    if (!atual) throw new NaoEncontradoError('Turno');
    this.validar({ inicio: d.inicio ?? atual.inicio, fim: d.fim ?? atual.fim });
    this.cacheTurnos = undefined;
    return this.db.turno.update({ where: { id }, data: d });
  }

  /** Janelas de hoje (antecedência mínima aplicada), sem contar ocupação. */
  async janelas(): Promise<Janela[]> {
    if (!this.cacheTurnos || this.cacheTurnos.expira < Date.now()) {
      this.cacheTurnos = { turnos: this.db.turno.findMany({ where: { ativo: true } }), expira: Date.now() + 30_000 };
    }
    return janelasDoDia(await this.cacheTurnos.turnos, this.relogio.agora(), this.antecedenciaMin);
  }

  /**
   * RF04: horários com vaga. Lotados não aparecem (RN01). Ocupa vaga todo pedido
   * que não foi cancelado (RN06: a vaga é ocupada na criação e liberada no cancelamento).
   */
  async disponiveis(): Promise<JanelaDisponivel[]> {
    const janelas = await this.janelas();
    if (!janelas.length) return [];
    const ocupacao = await this.db.pedido.groupBy({
      by: ['retiradaEm'],
      where: { retiradaEm: { in: janelas.map((j) => j.inicio) }, status: { not: 'CANCELADO' } },
      _count: true,
    });
    const ocupadasEm = new Map(ocupacao.map((o) => [o.retiradaEm.getTime(), o._count]));
    return janelas
      .map((j) => {
        const ocupadas = ocupadasEm.get(j.inicio.getTime()) ?? 0;
        return { inicio: j.inicio.toISOString(), turnoId: j.turnoId, turnoNome: j.turnoNome, capacidade: j.capacidade, ocupadas, vagas: j.capacidade - ocupadas };
      })
      .filter((j) => j.vagas > 0);
  }
}
