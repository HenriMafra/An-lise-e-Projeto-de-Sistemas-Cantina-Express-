import { instanteLocal, minutosDoDia, partesLocais } from './horario.js';

export const DURACAO_JANELA_MIN = 10;

export interface TurnoConfig {
  id: string;
  nome: string;
  inicio: string;
  fim: string;
  capacidadePorJanela: number;
  diasSemana: number[];
  ativo: boolean;
}

export interface Janela {
  inicio: Date;
  turnoId: string;
  turnoNome: string;
  capacidade: number;
}

/**
 * Gera as janelas de retirada de 10 min de HOJE a partir dos turnos (RF04, RF15).
 * Só oferece janelas com antecedência mínima (RN06). A capacidade é lida do turno
 * no momento do pedido: mudar a configuração vale só para pedidos novos (RF15).
 */
export function janelasDoDia(turnos: TurnoConfig[], agora: Date, antecedenciaMin: number): Janela[] {
  const hoje = partesLocais(agora);
  const limite = agora.getTime() + antecedenciaMin * 60_000;
  // Converte o fuso UMA vez (meia-noite de hoje em Brasília) e soma minutos — o Brasil
  // não tem horário de verão desde 2019. Otimização achada no perfil de CPU do teste de carga.
  const meiaNoite = instanteLocal(hoje.ano, hoje.mes, hoje.dia, 0, 0).getTime();
  const janelas: Janela[] = [];

  for (const turno of turnos) {
    if (!turno.ativo || !turno.diasSemana.includes(hoje.diaSemana)) continue;
    for (let m = minutosDoDia(turno.inicio); m + DURACAO_JANELA_MIN <= minutosDoDia(turno.fim); m += DURACAO_JANELA_MIN) {
      const inicio = new Date(meiaNoite + m * 60_000);
      if (inicio.getTime() < limite) continue;
      janelas.push({ inicio, turnoId: turno.id, turnoNome: turno.nome, capacidade: turno.capacidadePorJanela });
    }
  }
  return janelas.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
}

/** Instante em que termina o turno do dia da retirada (RN04). */
export function fimDoTurno(retiradaEm: Date, fim: string): Date {
  const d = partesLocais(retiradaEm);
  const m = minutosDoDia(fim);
  return instanteLocal(d.ano, d.mes, d.dia, Math.floor(m / 60), m % 60);
}
