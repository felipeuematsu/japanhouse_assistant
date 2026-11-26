// Tipos de dados da Central de Vendas.
// Tudo é guardado como documento JSON (id + dados), no navegador ou no Supabase.

export type TipoProduto = 'unico' | 'kit' | 'kit_aleatorio';

export interface Componente {
  sku: string;
  qtd: number;
}

export interface Produto {
  sku: string;
  nome: string;
  /** Códigos de barras conhecidos (sem zeros à esquerda não é obrigatório; a comparação normaliza). */
  gtin: string[];
  ncm?: string;
  origem?: string;
  /** Custo médio do UpSeller (0 quando não informado). */
  custo: number;
  tipo: TipoProduto;
  componentes: Componente[];
  /** Outros SKUs que apontam para este (apelidos do UpSeller, ex.: XXX-X1). */
  apelidos: string[];
  ativo: boolean;
}

export interface NotaSaida {
  numero: number;
  serie: number;
  status?: string;
  chave?: string | null;
}

export interface ItemPedido {
  sku: string;
  nome: string;
  qtd: number;
  preco: number;
  cancelado: boolean;
}

export interface Pedido {
  /** id do pedido no UpSeller */
  id: string;
  plataforma: string;
  loja: string;
  numero: string;
  /** 'AAAA-MM-DD HH:mm:ss', horário de Brasília */
  criadoEm: string;
  pagoEm?: string | null;
  estado: string;
  estadoPlataforma?: string | null;
  cancelado: boolean;
  valor: number;
  nf: NotaSaida | null;
  itens: ItemPedido[];
}

export interface ItemNota {
  /** número do item na nota (1, 2, ...) */
  n: number;
  codigo: string;
  ean: string | null;
  descricao: string;
  ncm?: string | null;
  cfop?: string | null;
  unidade: string;
  qtd: number;
  valorUnit: number;
  /** SKU ligado manualmente (vence o automático) */
  sku?: string | null;
  /** unidades vendáveis por unidade da nota (caixa com 12 = 12). Padrão 1. */
  fator?: number | null;
}

export type OrigemNota = 'xml' | 'manual' | 'saldo_inicial';

export interface NotaEntrada {
  /** chave de acesso (44 dígitos) ou CNPJ-modelo-série-número */
  id: string;
  modelo: string; // '55' NF-e, '65' NFC-e, 'SI' saldo inicial
  numero: number;
  serie: number;
  chave?: string | null;
  emitenteCnpj: string;
  emitenteNome: string;
  destinatarioCnpj: string;
  /** 'AAAA-MM-DD' */
  emissao: string;
  total: number;
  itens: ItemNota[];
  origem: OrigemNota;
  observacao?: string;
}

/** Marcação manual: "essa venda já tinha nota". */
export interface Marcacao {
  id: string;
  pedidoId: string;
  sku: string;
  qtd: number;
  motivo: string;
  criadoEm: string;
}

/** Liga um código de nota (por emitente) ou um SKU vendido desconhecido a um SKU do armazém. */
export interface DePara {
  /** `${tipo}|${chave}` */
  id: string;
  tipo: 'nota' | 'venda';
  /** tipo nota: CNPJ do emitente ('*' = qualquer); tipo venda: '*' */
  emitenteCnpj: string;
  /** código do produto na nota, EAN, ou SKU vendido */
  codigo: string;
  sku: string;
  fator: number;
}

export interface Importacao {
  id: string;
  origem: string;
  arquivo: string;
  criadoEm: string;
  resumo: Record<string, number | string>;
}

export interface Dados {
  produtos: Produto[];
  pedidos: Pedido[];
  notas: NotaEntrada[];
  marcacoes: Marcacao[];
  dePara: DePara[];
  importacoes: Importacao[];
}

export const CNPJ_LUXFORGE = '61163233000108';
