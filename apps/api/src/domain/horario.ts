/**
 * Utilitários de data/hora no fuso da cantina (America/Sao_Paulo), independentes
 * do fuso do servidor (o servidor em nuvem normalmente roda em UTC).
 */
export const FUSO = 'America/Sao_Paulo';

const formatador = new Intl.DateTimeFormat('en-US', {
  timeZone: FUSO,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
});
const DIAS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export interface PartesLocais {
  ano: number;
  mes: number;
  dia: number;
  hora: number;
  minuto: number;
  diaSemana: number;
}

export function partesLocais(instante: Date): PartesLocais {
  const p = Object.fromEntries(formatador.formatToParts(instante).map((x) => [x.type, x.value]));
  return { ano: +p.year, mes: +p.month, dia: +p.day, hora: +p.hour, minuto: +p.minute, diaSemana: DIAS[p.weekday] };
}

/** Converte "dia D às HH:MM no horário de Brasília" em um instante (Date UTC). */
export function instanteLocal(ano: number, mes: number, dia: number, hora: number, minuto: number): Date {
  const palpite = Date.UTC(ano, mes - 1, dia, hora, minuto);
  const p = partesLocais(new Date(palpite));
  const comoUtc = Date.UTC(p.ano, p.mes - 1, p.dia, p.hora, p.minuto);
  return new Date(palpite - (comoUtc - palpite));
}

export function minutosDoDia(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
