import type { Perfil } from '../generated/prisma/client.js';
import type { DadosAdicional, DadosProduto, ProdutoAdmin } from '../services/ProdutoService.js';
import type { Ator } from '../shared/tipos.js';
import { AcessoNegadoError } from '../shared/erros.js';

/**
 * PADRÃO PROXY (de proteção) — mesma interface do ProdutoService, mas antes de
 * delegar verifica se o perfil de quem chama tem permissão (RF11, RNF06).
 * O serviço real fica livre de "if (perfil !== 'ADMIN')" (SRP).
 *
 * Regras:
 *   - cadastrar/editar/desativar produtos e adicionais → só ADMIN (RF11)
 *   - marcar esgotado → ATENDENTE ou ADMIN (RF12)
 */
export class ProdutoServiceProtectionProxy implements ProdutoAdmin {
  constructor(private readonly real: ProdutoAdmin) {}

  private exigir(ator: Ator, ...perfis: Perfil[]) {
    if (!perfis.includes(ator.perfil)) throw new AcessoNegadoError();
  }

  async listar(ator: Ator) {
    this.exigir(ator, 'ADMIN', 'ATENDENTE');
    return this.real.listar(ator);
  }
  async criar(dados: DadosProduto, ator: Ator) {
    this.exigir(ator, 'ADMIN');
    return this.real.criar(dados, ator);
  }
  async atualizar(id: string, dados: Partial<DadosProduto>, ator: Ator) {
    this.exigir(ator, 'ADMIN');
    return this.real.atualizar(id, dados, ator);
  }
  async desativar(id: string, ator: Ator) {
    this.exigir(ator, 'ADMIN');
    return this.real.desativar(id, ator);
  }
  async marcarEsgotado(id: string, esgotado: boolean, ator: Ator) {
    this.exigir(ator, 'ADMIN', 'ATENDENTE');
    return this.real.marcarEsgotado(id, esgotado, ator);
  }
  async listarAdicionais(ator: Ator) {
    this.exigir(ator, 'ADMIN', 'ATENDENTE');
    return this.real.listarAdicionais(ator);
  }
  async criarAdicional(dados: DadosAdicional, ator: Ator) {
    this.exigir(ator, 'ADMIN');
    return this.real.criarAdicional(dados, ator);
  }
  async atualizarAdicional(id: string, dados: Partial<DadosAdicional>, ator: Ator) {
    this.exigir(ator, 'ADMIN');
    return this.real.atualizarAdicional(id, dados, ator);
  }
}
