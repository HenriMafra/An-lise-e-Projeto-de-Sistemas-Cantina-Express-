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

export type StatusPedido = 'AGUARDANDO_PAGAMENTO' | 'PAGO' | 'EM_PREPARO' | 'PRONTO' | 'RETIRADO' | 'CANCELADO' | 'NAO_RETIRADO';

export interface PedidoBase {
  id: string;
  numero: number;
  status: StatusPedido;
  statusRotulo: string;
  totalCentavos: number;
  retiradaEm: string;
  turno: string;
  criadoEm: string;
  pagoEm: string | null;
  prontoEm: string | null;
  motivoCancelamento: string | null;
  itens: { produtoId: string; nome: string; quantidade: number; precoUnitarioCentavos: number; adicionais: AdicionalCardapio[] }[];
}
export interface PedidoCliente extends PedidoBase {
  codigoRetirada: string;
  expiraEm: string;
  podeCancelar: boolean;
  estornado: boolean;
  pagamento: { metodo: 'PIX' | 'CARTAO'; status: string; pixCopiaECola: string | null; referencia: string | null } | null;
}
export interface PedidoCozinha extends PedidoBase {
  cliente: string;
}
export interface Horario {
  inicio: string;
  turnoNome: string;
  vagas: number;
}
