const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const FUSO = 'America/Sao_Paulo'; // horários sempre no fuso da cantina

/** Valores trafegam em centavos (inteiros); só a tela converte para reais. */
export const reais = (centavos: number) => moeda.format(centavos / 100);
export const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: FUSO });
export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: FUSO });
export const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: FUSO });
