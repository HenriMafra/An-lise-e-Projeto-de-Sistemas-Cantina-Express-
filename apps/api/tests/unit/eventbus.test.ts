import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/events/EventBus.js';

describe('EventBus (Observer)', () => {
  it('entrega o evento a todos os ouvintes', async () => {
    const bus = new EventBus<{ teste: { n: number } }>();
    const a = vi.fn();
    const b = vi.fn();
    bus.on('teste', a);
    bus.on('teste', b);
    bus.emit('teste', { n: 1 });
    await bus.aguardar();
    expect(a).toHaveBeenCalledWith({ n: 1 });
    expect(b).toHaveBeenCalledWith({ n: 1 });
  });

  it('um ouvinte com erro não impede os outros', async () => {
    const bus = new EventBus<{ teste: null }>();
    const ok = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    bus.on('teste', () => {
      throw new Error('falhou');
    });
    bus.on('teste', ok);
    bus.emit('teste', null);
    await bus.aguardar();
    expect(ok).toHaveBeenCalled();
  });
});
