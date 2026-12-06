import type { Cardapio, CardapioLeitura } from '../services/CardapioService.js';

/**
 * PADRÃO PROXY (de cache) — mesma interface do CardapioService; guarda o resultado
 * por até N segundos (ADR-04). No pico do intervalo, 300 alunos abrindo o cardápio
 * viram 1 consulta ao banco por minuto em vez de 300 (RNF02, RNF03).
 *
 * Para não mostrar um produto esgotado como disponível (RF12), o cache é limpo
 * sempre que o evento "cardapio.alterado" é publicado (ver container.ts).
 */
export class CardapioCacheProxy implements CardapioLeitura {
  private cache: { valor: Cardapio; expiraEm: number } | undefined;
  private emAndamento: Promise<Cardapio> | undefined;
  acertos = 0;
  falhas = 0;

  constructor(
    private readonly real: CardapioLeitura,
    private readonly ttlSegundos: number,
    private readonly agora: () => number = Date.now,
  ) {}

  async obter(): Promise<Cardapio> {
    if (this.cache && this.cache.expiraEm > this.agora()) {
      this.acertos++;
      return this.cache.valor;
    }
    this.falhas++;
    // Se 300 requisições chegam juntas com o cache vazio, só uma vai ao banco.
    this.emAndamento ??= this.real.obter().finally(() => (this.emAndamento = undefined));
    const valor = await this.emAndamento;
    this.cache = { valor, expiraEm: this.agora() + this.ttlSegundos * 1000 };
    return valor;
  }

  invalidar() {
    this.cache = undefined;
  }
}
