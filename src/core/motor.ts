// Motor da Central de Vendas: abre os pedidos em unidades por SKU do armazém
// e liga cada unidade à nota de entrada mais antiga do mesmo SKU que ainda tem saldo (FIFO).
import { normalizarEan } from './nfe';
import { pedidoCancelado } from './importar';
import { CNPJ_LUXFORGE } from './tipos';
import type { Dados, DePara, NotaEntrada, Pedido, Produto } from './tipos';

export type StatusLinha = 'coberta' | 'manual' | 'parcial' | 'sem_nota' | 'pendente';
export type Problema = 'sku_desconhecido' | 'sem_composicao';

export interface Alocacao {
  notaId: string;
  notaNumero: number;
  modelo: string;
  emitenteNome: string;
  item: number;
  qtd: number;
  /** nota emitida depois da venda */
  posterior: boolean;
  custoUnit: number;
}

export interface LinhaVenda {
  chave: string;
  pedidoId: string;
  pedidoNumero: string;
  plataforma: string;
  /** 'AAAA-MM-DD HH:mm:ss' */
  data: string;
  skuVendido: string;
  sku: string;
  nome: string;
  qtd: number;
  manual: number;
  alocado: number;
  alocacoes: Alocacao[];
  status: StatusLinha;
  problema?: Problema;
}

export interface Oferta {
  notaId: string;
  nota: NotaEntrada;
  item: number;
  descricao: string;
  sku: string;
  qtd: number;
  saldo: number;
  custoUnit: number;
}

export interface PendenciaNota {
  notaId: string;
  nota: NotaEntrada;
  item: number;
  descricao: string;
  ean: string | null;
  codigo: string;
}

export interface ResumoSku {
  sku: string;
  nome: string;
  produto?: Produto;
  vendido: number;
  coberto: number;
  manual: number;
  semNota: number;
  pendente: number;
  saldoNotas: number;
  notas: string[];
}

export type StatusPedido = 'coberto' | 'manual' | 'parcial' | 'sem_nota' | 'pendente' | 'cancelado';

export interface ResumoPedido {
  pedido: Pedido;
  status: StatusPedido;
  linhas: LinhaVenda[];
  unidades: number;
  semNota: number;
}

export interface Resultado {
  linhas: LinhaVenda[];
  ofertas: Oferta[];
  pedidos: ResumoPedido[];
  porSku: ResumoSku[];
  pendenciasNota: PendenciaNota[];
  notasReferencia: NotaEntrada[];
  totais: { pedidos: number; cancelados: number; unidades: number; cobertas: number; manuais: number; semNota: number; pendentes: number };
}

export interface Indices {
  produtos: Map<string, Produto>;
  apelidos: Map<string, string>;
  porGtin: Map<string, string>;
  deParaVenda: Map<string, DePara>;
  deParaNota: Map<string, DePara>;
}

export function criarIndices(d: Pick<Dados, 'produtos' | 'dePara'>): Indices {
  const produtos = new Map(d.produtos.map((p) => [p.sku, p]));
  const apelidos = new Map<string, string>();
  const porGtin = new Map<string, string>();
  for (const p of d.produtos) {
    for (const a of p.apelidos) if (!produtos.has(a)) apelidos.set(a, p.sku);
    if (p.tipo === 'unico') for (const g of p.gtin) if (!porGtin.has(g)) porGtin.set(g, p.sku);
  }
  const deParaVenda = new Map<string, DePara>();
  const deParaNota = new Map<string, DePara>();
  for (const m of d.dePara) {
    if (m.tipo === 'venda') deParaVenda.set(m.codigo, m);
    else deParaNota.set(`${m.emitenteCnpj}|${m.codigo}`, m);
  }
  return { produtos, apelidos, porGtin, deParaVenda, deParaNota };
}

/** SKU do armazém para um SKU vendido (anúncio). */
export function resolverSkuVenda(sku: string, ix: Indices): string | null {
  if (ix.produtos.has(sku)) return sku;
  const m = ix.deParaVenda.get(sku);
  if (m) return m.sku;
  const a = ix.apelidos.get(sku);
  if (a) return a;
  const semX1 = sku.replace(/-X1$/i, '');
  if (semX1 !== sku && ix.produtos.has(semX1)) return semX1;
  const semVar = sku.replace(/-VAR$/i, '');
  if (semVar !== sku && ix.produtos.has(semVar)) return semVar;
  return null;
}

/** SKU e fator de um item de nota. */
export function resolverItemNota(nota: NotaEntrada, item: NotaEntrada['itens'][number], ix: Indices): { sku: string; fator: number } | null {
  const ean = normalizarEan(item.ean);
  const porCodigo = ix.deParaNota.get(`${nota.emitenteCnpj}|${item.codigo}`) ?? (ean ? ix.deParaNota.get(`*|${ean}`) : undefined);
  if (item.sku) return { sku: item.sku, fator: item.fator || porCodigo?.fator || 1 };
  if (porCodigo) return { sku: porCodigo.sku, fator: item.fator || porCodigo.fator || 1 };
  if (ean) {
    const sku = ix.porGtin.get(ean);
    if (sku) return { sku, fator: item.fator || 1 };
  }
  return null;
}

interface Pedaco {
  sku: string;
  qtd: number;
  problema?: Problema;
}

function abrir(sku: string, qtd: number, ix: Indices, profundidade = 0): Pedaco[] {
  const p = ix.produtos.get(sku);
  if (!p) return [{ sku, qtd, problema: 'sku_desconhecido' }];
  if (p.tipo === 'unico') return [{ sku, qtd }];
  if (p.tipo === 'kit_aleatorio' || p.componentes.length === 0 || profundidade > 3) return [{ sku, qtd, problema: 'sem_composicao' }];
  return p.componentes.flatMap((c) => abrir(c.sku, c.qtd * qtd, ix, profundidade + 1));
}

export function notaConta(n: NotaEntrada): boolean {
  return n.origem === 'saldo_inicial' || n.destinatarioCnpj === CNPJ_LUXFORGE;
}

export function calcular(d: Dados): Resultado {
  const ix = criarIndices(d);

  // 1. Ofertas (itens de nota com SKU), da nota mais antiga para a mais nova
  const ofertas: Oferta[] = [];
  const pendenciasNota: PendenciaNota[] = [];
  const notasReferencia: NotaEntrada[] = [];
  const notasOrdenadas = [...d.notas].sort((a, b) => a.emissao.localeCompare(b.emissao) || a.id.localeCompare(b.id));
  for (const nota of notasOrdenadas) {
    if (!notaConta(nota)) {
      notasReferencia.push(nota);
      continue;
    }
    for (const it of nota.itens) {
      const r = resolverItemNota(nota, it, ix);
      if (!r) {
        pendenciasNota.push({ notaId: nota.id, nota, item: it.n, descricao: it.descricao, ean: it.ean, codigo: it.codigo });
        continue;
      }
      const qtd = it.qtd * r.fator;
      ofertas.push({ notaId: nota.id, nota, item: it.n, descricao: it.descricao, sku: r.sku, qtd, saldo: qtd, custoUnit: r.fator ? it.valorUnit / r.fator : it.valorUnit });
    }
  }
  const ofertasPorSku = new Map<string, Oferta[]>();
  for (const o of ofertas) {
    const l = ofertasPorSku.get(o.sku) ?? [];
    l.push(o);
    ofertasPorSku.set(o.sku, l);
  }

  // 2. Linhas de venda (pedidos válidos abertos em SKUs do armazém)
  const linhas: LinhaVenda[] = [];
  const resumoPedidos = new Map<string, ResumoPedido>();
  const pedidosOrdenados = [...d.pedidos].sort((a, b) => a.criadoEm.localeCompare(b.criadoEm) || a.id.localeCompare(b.id));
  let cancelados = 0;
  for (const p of pedidosOrdenados) {
    const rp: ResumoPedido = { pedido: p, status: 'coberto', linhas: [], unidades: 0, semNota: 0 };
    resumoPedidos.set(p.id, rp);
    if (pedidoCancelado(p)) {
      rp.status = 'cancelado';
      cancelados++;
      continue;
    }
    p.itens.forEach((it, idx) => {
      if (it.cancelado || it.qtd <= 0) return;
      const base = resolverSkuVenda(it.sku, ix);
      const pedacos = base ? abrir(base, it.qtd, ix) : [{ sku: it.sku, qtd: it.qtd, problema: 'sku_desconhecido' as const }];
      pedacos.forEach((pc, j) => {
        const prod = ix.produtos.get(pc.sku);
        const l: LinhaVenda = {
          chave: `${p.id}:${idx}:${j}`,
          pedidoId: p.id,
          pedidoNumero: p.numero,
          plataforma: p.plataforma,
          data: p.criadoEm,
          skuVendido: it.sku,
          sku: pc.sku,
          nome: prod?.nome || it.nome,
          qtd: pc.qtd,
          manual: 0,
          alocado: 0,
          alocacoes: [],
          status: 'sem_nota',
          problema: pc.problema,
        };
        linhas.push(l);
        rp.linhas.push(l);
      });
    });
  }

  // 3. Marcações manuais (consomem a demanda antes das notas)
  const manuais = new Map<string, number>();
  for (const m of d.marcacoes) {
    const k = `${m.pedidoId}|${m.sku}`;
    manuais.set(k, (manuais.get(k) ?? 0) + m.qtd);
  }
  for (const l of linhas) {
    const k = `${l.pedidoId}|${l.sku}`;
    const disp = manuais.get(k) ?? 0;
    if (disp > 0) {
      const usa = Math.min(disp, l.qtd);
      l.manual = usa;
      manuais.set(k, disp - usa);
    }
  }

  // 4. FIFO
  for (const l of linhas) {
    if (l.problema) continue;
    let falta = l.qtd - l.manual;
    const fila = ofertasPorSku.get(l.sku) ?? [];
    for (const o of fila) {
      if (falta <= 0) break;
      if (o.saldo <= 0) continue;
      const usa = Math.min(o.saldo, falta);
      o.saldo -= usa;
      falta -= usa;
      l.alocado += usa;
      l.alocacoes.push({
        notaId: o.notaId,
        notaNumero: o.nota.numero,
        modelo: o.nota.modelo,
        emitenteNome: o.nota.emitenteNome,
        item: o.item,
        qtd: usa,
        posterior: o.nota.emissao > l.data.slice(0, 10),
        custoUnit: o.custoUnit,
      });
    }
  }

  // 5. Status
  const totais = { pedidos: 0, cancelados, unidades: 0, cobertas: 0, manuais: 0, semNota: 0, pendentes: 0 };
  for (const l of linhas) {
    const coberto = l.alocado + l.manual;
    if (l.problema && l.manual < l.qtd) l.status = 'pendente';
    else if (coberto >= l.qtd) l.status = l.manual > 0 && l.alocado === 0 ? 'manual' : 'coberta';
    else if (coberto > 0) l.status = 'parcial';
    else l.status = 'sem_nota';
    totais.unidades += l.qtd;
    totais.manuais += l.manual;
    totais.cobertas += l.alocado;
    if (l.status === 'pendente') totais.pendentes += l.qtd - l.manual;
    else totais.semNota += l.qtd - l.alocado - l.manual;
  }
  for (const rp of resumoPedidos.values()) {
    if (rp.status === 'cancelado') continue;
    totais.pedidos++;
    rp.unidades = rp.linhas.reduce((s, l) => s + l.qtd, 0);
    rp.semNota = rp.linhas.reduce((s, l) => s + (l.qtd - l.alocado - l.manual), 0);
    const st = rp.linhas.map((l) => l.status);
    if (st.length === 0) rp.status = 'pendente';
    else if (st.includes('pendente')) rp.status = 'pendente';
    else if (st.every((s) => s === 'sem_nota')) rp.status = 'sem_nota';
    else if (st.some((s) => s === 'sem_nota' || s === 'parcial')) rp.status = 'parcial';
    else if (st.every((s) => s === 'manual')) rp.status = 'manual';
    else rp.status = 'coberto';
  }

  // 6. Resumo por SKU
  const porSkuMap = new Map<string, ResumoSku>();
  const resumo = (sku: string, nome: string): ResumoSku => {
    let r = porSkuMap.get(sku);
    if (!r) {
      r = { sku, nome: ix.produtos.get(sku)?.nome || nome, produto: ix.produtos.get(sku), vendido: 0, coberto: 0, manual: 0, semNota: 0, pendente: 0, saldoNotas: 0, notas: [] };
      porSkuMap.set(sku, r);
    }
    return r;
  };
  for (const l of linhas) {
    const r = resumo(l.sku, l.nome);
    r.vendido += l.qtd;
    r.coberto += l.alocado;
    r.manual += l.manual;
    if (l.status === 'pendente') r.pendente += l.qtd - l.manual;
    else r.semNota += l.qtd - l.alocado - l.manual;
    for (const a of l.alocacoes) if (!r.notas.includes(String(a.notaNumero))) r.notas.push(String(a.notaNumero));
  }
  for (const o of ofertas) resumo(o.sku, o.descricao).saldoNotas += o.saldo;

  return {
    linhas,
    ofertas,
    pedidos: [...resumoPedidos.values()].sort((a, b) => b.pedido.criadoEm.localeCompare(a.pedido.criadoEm)),
    porSku: [...porSkuMap.values()].sort((a, b) => b.semNota - a.semNota || b.vendido - a.vendido || a.sku.localeCompare(b.sku)),
    pendenciasNota,
    notasReferencia,
    totais,
  };
}
