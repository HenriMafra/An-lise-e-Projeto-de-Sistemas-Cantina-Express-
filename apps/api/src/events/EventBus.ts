/**
 * PADRÃO OBSERVER — publicação/assinatura de eventos de domínio.
 *
 * Quem publica (ex.: ProdutoService, PedidoService) não sabe quem escuta (cache do
 * cardápio, WebSocket, notificações, auditoria). Para reagir a um evento novo, basta
 * assinar: nenhuma regra de negócio existente é alterada (OCP / RNF08).
 */
export type Ouvinte<T> = (payload: T) => void | Promise<void>;

export class EventBus<Eventos extends object> {
  private ouvintes = new Map<keyof Eventos, Ouvinte<never>[]>();
  private pendentes = new Set<Promise<unknown>>();

  on<K extends keyof Eventos>(evento: K, ouvinte: Ouvinte<Eventos[K]>) {
    const lista = this.ouvintes.get(evento) ?? [];
    lista.push(ouvinte as Ouvinte<never>);
    this.ouvintes.set(evento, lista);
  }

  /** Dispara o evento. Um ouvinte com erro não derruba a operação de quem publicou. */
  emit<K extends keyof Eventos>(evento: K, payload: Eventos[K]) {
    for (const ouvinte of this.ouvintes.get(evento) ?? []) {
      const p = Promise.resolve()
        .then(() => (ouvinte as Ouvinte<Eventos[K]>)(payload))
        .catch((erro) => console.error(`[EventBus] erro no ouvinte de "${String(evento)}":`, erro))
        .finally(() => this.pendentes.delete(p));
      this.pendentes.add(p);
    }
  }

  /** Usado nos testes: espera todos os ouvintes assíncronos terminarem. */
  async aguardar() {
    while (this.pendentes.size) await Promise.all([...this.pendentes]);
  }
}
