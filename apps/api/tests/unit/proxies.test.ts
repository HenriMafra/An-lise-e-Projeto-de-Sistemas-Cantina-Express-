import { describe, expect, it, vi } from 'vitest';
import { CardapioCacheProxy } from '../../src/proxies/CardapioCacheProxy.js';
import { ProdutoServiceProtectionProxy } from '../../src/proxies/ProdutoServiceProtectionProxy.js';
import type { ProdutoAdmin } from '../../src/services/ProdutoService.js';
import { AcessoNegadoError } from '../../src/shared/erros.js';

describe('Proxy de cache do cardápio (RNF02)', () => {
  const cardapio = { geradoEm: 'x', categorias: [] };

  it('consulta o serviço real uma vez e depois responde do cache', async () => {
    const real = { obter: vi.fn().mockResolvedValue(cardapio) };
    const proxy = new CardapioCacheProxy(real, 60);
    await proxy.obter();
    await proxy.obter();
    await proxy.obter();
    expect(real.obter).toHaveBeenCalledTimes(1);
    expect(proxy.acertos).toBe(2);
  });

  it('expira após o TTL', async () => {
    let agora = 0;
    const real = { obter: vi.fn().mockResolvedValue(cardapio) };
    const proxy = new CardapioCacheProxy(real, 60, () => agora);
    await proxy.obter();
    agora = 61_000;
    await proxy.obter();
    expect(real.obter).toHaveBeenCalledTimes(2);
  });

  it('invalidar() força nova consulta (produto esgotado aparece na hora — RF12)', async () => {
    const real = { obter: vi.fn().mockResolvedValue(cardapio) };
    const proxy = new CardapioCacheProxy(real, 60);
    await proxy.obter();
    proxy.invalidar();
    await proxy.obter();
    expect(real.obter).toHaveBeenCalledTimes(2);
  });

  it('requisições simultâneas com cache vazio geram uma única consulta', async () => {
    const real = { obter: vi.fn().mockImplementation(() => new Promise((r) => setTimeout(() => r(cardapio), 10))) };
    const proxy = new CardapioCacheProxy(real, 60);
    await Promise.all(Array.from({ length: 50 }, () => proxy.obter()));
    expect(real.obter).toHaveBeenCalledTimes(1);
  });
});

describe('Proxy de proteção de produtos (RF11, RNF06)', () => {
  const real: ProdutoAdmin = {
    listar: vi.fn(),
    criar: vi.fn().mockResolvedValue({ id: '1' }),
    atualizar: vi.fn(),
    desativar: vi.fn(),
    marcarEsgotado: vi.fn(),
    listarAdicionais: vi.fn(),
    criarAdicional: vi.fn(),
    atualizarAdicional: vi.fn(),
  };
  const proxy = new ProdutoServiceProtectionProxy(real);
  const ator = (perfil: 'CLIENTE' | 'ATENDENTE' | 'ADMIN') => ({ id: 'u', nome: 'u', perfil });

  it('admin pode criar produto', async () => {
    await expect(proxy.criar({ nome: 'X', precoCentavos: 1 }, ator('ADMIN'))).resolves.toEqual({ id: '1' });
  });

  it.each(['CLIENTE', 'ATENDENTE'] as const)('%s não pode criar produto e o serviço real nem é chamado', async (perfil) => {
    vi.mocked(real.criar).mockClear();
    await expect(proxy.criar({ nome: 'X', precoCentavos: 1 }, ator(perfil))).rejects.toBeInstanceOf(AcessoNegadoError);
    expect(real.criar).not.toHaveBeenCalled();
  });

  it('atendente pode marcar esgotado, cliente não (RF12)', async () => {
    await expect(proxy.marcarEsgotado('p', true, ator('ATENDENTE'))).resolves.toBeUndefined();
    await expect(proxy.marcarEsgotado('p', true, ator('CLIENTE'))).rejects.toBeInstanceOf(AcessoNegadoError);
  });
});
