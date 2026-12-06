import { describe, expect, it } from 'vitest';
import { cantinaPodeCancelar, clientePodeCancelar, garantirTransicao, podeTransicionar } from '../../src/domain/StatusPedido.js';
import { fimDoTurno, janelasDoDia } from '../../src/domain/JanelasRetirada.js';
import { ConflitoError } from '../../src/shared/erros.js';

describe('Máquina de estados do pedido (RF06)', () => {
  it('segue o fluxo feliz', () => {
    expect(podeTransicionar('AGUARDANDO_PAGAMENTO', 'PAGO')).toBe(true);
    expect(podeTransicionar('PAGO', 'EM_PREPARO')).toBe(true);
    expect(podeTransicionar('EM_PREPARO', 'PRONTO')).toBe(true);
    expect(podeTransicionar('PRONTO', 'RETIRADO')).toBe(true);
  });

  it('não pula etapas: não vai para a cozinha sem pagamento (RF05)', () => {
    expect(podeTransicionar('AGUARDANDO_PAGAMENTO', 'EM_PREPARO')).toBe(false);
    expect(() => garantirTransicao('AGUARDANDO_PAGAMENTO', 'PRONTO')).toThrow(ConflitoError);
  });

  it('estados finais não mudam', () => {
    for (const final of ['RETIRADO', 'CANCELADO', 'NAO_RETIRADO'] as const) expect(podeTransicionar(final, 'PAGO')).toBe(false);
  });

  it('RN03: cliente cancela só antes do preparo; RF16: cantina cancela pago ou em preparo', () => {
    expect(clientePodeCancelar('PAGO')).toBe(true);
    expect(clientePodeCancelar('EM_PREPARO')).toBe(false);
    expect(cantinaPodeCancelar('EM_PREPARO')).toBe(true);
    expect(cantinaPodeCancelar('PRONTO')).toBe(false);
  });
});

describe('Janelas de retirada (RF04, RN06)', () => {
  const turno = { id: 't', nome: 'Manhã', inicio: '07:00', fim: '12:00', capacidadePorJanela: 20, diasSemana: [1, 2, 3, 4, 5, 6], ativo: true };
  const segunda10h = new Date('2026-12-07T13:00:00Z');

  it('gera janelas de 10 min a partir de agora + 15 min de antecedência', () => {
    const janelas = janelasDoDia([turno], segunda10h, 15);
    expect(janelas[0].inicio.toISOString()).toBe('2026-12-07T13:20:00.000Z'); // 10:20 em Brasília
    expect(janelas.at(-1)!.inicio.toISOString()).toBe('2026-12-07T14:50:00.000Z'); // 11:50 (última que termina até 12:00)
    expect(janelas).toHaveLength(10);
  });

  it('não oferece janelas em dia sem funcionamento (domingo)', () => {
    expect(janelasDoDia([turno], new Date('2026-12-06T13:00:00Z'), 15)).toHaveLength(0);
  });

  it('turno inativo não gera janelas', () => {
    expect(janelasDoDia([{ ...turno, ativo: false }], segunda10h, 15)).toHaveLength(0);
  });

  it('calcula o fim do turno no fuso de Brasília (RN04)', () => {
    expect(fimDoTurno(new Date('2026-12-07T13:20:00Z'), '12:00').toISOString()).toBe('2026-12-07T15:00:00.000Z');
  });
});
