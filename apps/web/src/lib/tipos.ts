export type Perfil = 'CLIENTE' | 'ATENDENTE' | 'ADMIN';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
  canalNotificacao: 'EMAIL' | 'PUSH';
  emailConfirmado: boolean;
  ativo: boolean;
}

export interface AdicionalCardapio {
  id: string;
  nome: string;
  precoCentavos: number;
}
export interface ProdutoCardapio {
  id: string;
  nome: string;
  descricao: string;
  categoria: string;
  precoCentavos: number;
  fotoUrl: string | null;
  esgotado: boolean;
  adicionais: AdicionalCardapio[];
}
export interface Cardapio {
  geradoEm: string;
  categorias: { nome: string; produtos: ProdutoCardapio[] }[];
}

export interface ItemCotado {
  produtoId: string;
  nome: string;
  descricao: string;
  quantidade: number;
  adicionais: AdicionalCardapio[];
  precoUnitarioCentavos: number;
  subtotalCentavos: number;
}
export interface Cotacao {
  itens: ItemCotado[];
  indisponiveis: { produtoId: string; motivo: string }[];
  totalCentavos: number;
}
