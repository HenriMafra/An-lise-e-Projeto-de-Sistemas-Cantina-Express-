import type { Db } from '../database/Database.js';
import type { Eventos } from '../events/eventos.js';
import type { Ator } from '../shared/tipos.js';
import { NaoEncontradoError } from '../shared/erros.js';

export interface DadosProduto {
  nome: string;
  descricao?: string;
  categoria?: string;
  precoCentavos: number;
  fotoUrl?: string | null;
  ativo?: boolean;
  adicionais?: string[];
}
export interface DadosAdicional {
  nome: string;
  precoCentavos: number;
  ativo?: boolean;
}

/**
 * Operações de gestão do cardápio (RF11, RF12).
 * ISP: interface separada da leitura do cardápio (CardapioLeitura).
 */
export interface ProdutoAdmin {
  listar(ator: Ator): Promise<unknown[]>;
  criar(dados: DadosProduto, ator: Ator): Promise<{ id: string }>;
  atualizar(id: string, dados: Partial<DadosProduto>, ator: Ator): Promise<{ id: string }>;
  desativar(id: string, ator: Ator): Promise<void>;
  marcarEsgotado(id: string, esgotado: boolean, ator: Ator): Promise<void>;
  listarAdicionais(ator: Ator): Promise<unknown[]>;
  criarAdicional(dados: DadosAdicional, ator: Ator): Promise<{ id: string }>;
  atualizarAdicional(id: string, dados: Partial<DadosAdicional>, ator: Ator): Promise<{ id: string }>;
}

export class ProdutoService implements ProdutoAdmin {
  constructor(
    private readonly db: Db,
    private readonly eventos: Eventos,
  ) {}

  listar() {
    return this.db.produto.findMany({
      orderBy: [{ categoria: 'asc' }, { nome: 'asc' }],
      include: { adicionais: { select: { adicionalId: true } } },
    });
  }

  async criar(dados: DadosProduto) {
    const { adicionais = [], ...campos } = dados;
    const produto = await this.db.produto.create({
      data: { ...campos, adicionais: { create: adicionais.map((adicionalId) => ({ adicionalId })) } },
    });
    this.eventos.emit('cardapio.alterado', { produtoId: produto.id, motivo: 'produto criado' });
    return produto;
  }

  async atualizar(id: string, dados: Partial<DadosProduto>, ator: Ator) {
    const atual = await this.db.produto.findUnique({ where: { id } });
    if (!atual) throw new NaoEncontradoError('Produto');
    const { adicionais, ...campos } = dados;
    const produto = await this.db.$transaction(async (tx) => {
      if (adicionais) {
        await tx.produtoAdicional.deleteMany({ where: { produtoId: id } });
        await tx.produtoAdicional.createMany({ data: adicionais.map((adicionalId) => ({ produtoId: id, adicionalId })) });
      }
      return tx.produto.update({ where: { id }, data: campos });
    });
    if (dados.precoCentavos !== undefined && dados.precoCentavos !== atual.precoCentavos) {
      this.eventos.emit('produto.preco_alterado', { produtoId: id, de: atual.precoCentavos, para: dados.precoCentavos, atorId: ator.id });
    }
    this.eventos.emit('cardapio.alterado', { produtoId: id, motivo: 'produto atualizado' });
    return produto;
  }

  async desativar(id: string, ator: Ator) {
    await this.atualizar(id, { ativo: false }, ator);
  }

  async marcarEsgotado(id: string, esgotado: boolean, ator: Ator) {
    const existe = await this.db.produto.findUnique({ where: { id } });
    if (!existe) throw new NaoEncontradoError('Produto');
    await this.db.produto.update({ where: { id }, data: { esgotado } });
    this.eventos.emit('produto.esgotado', { produtoId: id, esgotado, atorId: ator.id });
    this.eventos.emit('cardapio.alterado', { produtoId: id, motivo: esgotado ? 'esgotado' : 'disponível' });
  }

  listarAdicionais() {
    return this.db.adicional.findMany({ orderBy: { nome: 'asc' } });
  }

  async criarAdicional(dados: DadosAdicional) {
    const adicional = await this.db.adicional.create({ data: dados });
    this.eventos.emit('cardapio.alterado', { motivo: 'adicional criado' });
    return adicional;
  }

  async atualizarAdicional(id: string, dados: Partial<DadosAdicional>) {
    if (!(await this.db.adicional.findUnique({ where: { id } }))) throw new NaoEncontradoError('Adicional');
    const adicional = await this.db.adicional.update({ where: { id }, data: dados });
    this.eventos.emit('cardapio.alterado', { motivo: 'adicional atualizado' });
    return adicional;
  }
}
