import { normalizarEan } from './nfe';
import type { Pedido, Produto, TipoProduto } from './tipos';

/** Formato gerado por scripts/upseller-extract.js (versão 1). */
export interface ArquivoUpSeller {
  versao: number;
  origem: 'upseller';
  extraidoEm: string;
  desde?: string;
  pedidos: any[];
  produtos: any[];
}

export function ehArquivoUpSeller(x: unknown): x is ArquivoUpSeller {
  const o = x as ArquivoUpSeller;
  return !!o && o.origem === 'upseller' && Array.isArray(o.pedidos) && Array.isArray(o.produtos);
}

const limpo = (v: unknown): string => {
  const s = v === undefined || v === null ? '' : String(v).trim();
  return s === 'null' || s === 'undefined' ? '' : s;
};

function listaGtin(p: any): string[] {
  const brutos = [p.gtin, ...(Array.isArray(p.gtins) ? p.gtins : [])];
  const out = new Set<string>();
  for (const b of brutos) {
    for (const parte of limpo(b).split(/[,;\s]+/)) {
      const n = normalizarEan(parte);
      if (n) out.add(n);
    }
  }
  return [...out];
}

export function normalizarProduto(p: any): Produto {
  const tipo: TipoProduto = p.tipo === 'kit' || p.tipo === 'kit_aleatorio' ? p.tipo : 'unico';
  return {
    sku: limpo(p.sku),
    nome: limpo(p.nome),
    gtin: listaGtin(p),
    ncm: limpo(p.ncm) || undefined,
    origem: limpo(p.origem) || undefined,
    custo: Number(p.custo) || 0,
    tipo,
    componentes: (p.componentes ?? [])
      .map((c: any) => ({ sku: limpo(c.sku), qtd: Number(c.qtd) || 1 }))
      .filter((c: { sku: string }) => c.sku),
    apelidos: (p.apelidos ?? []).map(limpo).filter(Boolean),
    ativo: p.ativo !== false,
  };
}

/** Junta um produto novo com o que já existia, sem perder GTIN, apelidos e NCM anotados antes. */
export function mesclarProduto(antigo: Produto | undefined, novo: Produto): Produto {
  if (!antigo) return novo;
  return {
    ...novo,
    nome: novo.nome || antigo.nome,
    gtin: [...new Set([...antigo.gtin, ...novo.gtin])],
    apelidos: [...new Set([...antigo.apelidos, ...novo.apelidos])],
    ncm: novo.ncm || antigo.ncm,
    origem: novo.origem || antigo.origem,
    custo: novo.custo || antigo.custo,
    componentes: novo.componentes.length ? novo.componentes : antigo.componentes,
  };
}

export function normalizarPedido(o: any): Pedido {
  const nf = o.nf && o.nf.numero ? { numero: Number(o.nf.numero), serie: Number(o.nf.serie), status: o.nf.status, chave: o.nf.chave ?? null } : null;
  return {
    id: limpo(o.id),
    plataforma: limpo(o.plataforma),
    loja: limpo(o.loja),
    numero: limpo(o.numero),
    criadoEm: limpo(o.criadoEm),
    pagoEm: limpo(o.pagoEm) || null,
    estado: limpo(o.estado),
    estadoPlataforma: limpo(o.estadoPlataforma) || null,
    cancelado: !!o.cancelado,
    valor: Number(o.valor) || 0,
    nf,
    itens: (o.itens ?? []).map((i: any) => ({
      sku: limpo(i.sku),
      nome: limpo(i.nome),
      qtd: Number(i.qtd) || 0,
      preco: Number(i.preco) || 0,
      cancelado: !!i.cancelado,
    })),
  };
}

/** Pedido que não conta como venda (cancelado no UpSeller ou na plataforma). */
export function pedidoCancelado(p: Pedido): boolean {
  return (
    p.cancelado ||
    p.estado === 'ignore' ||
    p.estado === 'cancelled' ||
    /cancel/i.test(p.estadoPlataforma ?? '')
  );
}

/** Arquivo de notas digitadas (cupons, saldo inicial) no formato da própria Central. */
export interface ArquivoNotas {
  origem: 'central-notas';
  versao: number;
  notas: import('./tipos').NotaEntrada[];
}

export function ehArquivoNotas(x: unknown): x is ArquivoNotas {
  const o = x as ArquivoNotas;
  return !!o && o.origem === 'central-notas' && Array.isArray(o.notas);
}
