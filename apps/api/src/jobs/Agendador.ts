import type { Container } from '../container.js';

/**
 * Tarefas automáticas (executadas a cada 30 s):
 *  - RN02: cancelar pedidos não pagos em 10 minutos;
 *  - RN04: marcar como "Não retirado" os pedidos prontos após o fim do turno;
 *  - refazer estornos que falharam com o gateway fora do ar (RN07, RNF11).
 *
 * As tarefas são idempotentes (o UPDATE só muda quem ainda está no status esperado),
 * então rodar em mais de uma instância da API não causa efeito duplicado.
 */
export function iniciarAgendador(c: Container, intervaloMs = 30_000) {
  let rodando = false;
  const executar = async () => {
    if (rodando) return;
    rodando = true;
    try {
      for (const tarefa of tarefas(c)) await tarefa();
    } catch (e) {
      console.error('[agendador]', e);
    } finally {
      rodando = false;
    }
  };
  const timer = setInterval(executar, intervaloMs);
  timer.unref();
  void executar();
  return () => clearInterval(timer);
}

export const tarefas = (c: Container) => [
  () => c.pedidos.expirarNaoPagos(), // RN02
  () => c.pedidos.marcarNaoRetirados(), // RN04
  () => c.pedidos.reprocessarEstornos(), // RN07 / RNF11
];
