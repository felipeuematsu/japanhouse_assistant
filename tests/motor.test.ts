import { describe, expect, it } from 'vitest';
import { calcular } from '../src/core/motor';
import type { Dados, NotaEntrada, Pedido, Produto } from '../src/core/tipos';

const prod = (sku: string, extra: Partial<Produto> = {}): Produto => ({
  sku, nome: sku, gtin: [], custo: 0, tipo: 'unico', componentes: [], apelidos: [], ativo: true, ...extra,
});
const pedido = (id: string, criadoEm: string, itens: [string, number][], extra: Partial<Pedido> = {}): Pedido => ({
  id, plataforma: 'tiktok', loja: 'loja', numero: id, criadoEm, estado: 'shipped', cancelado: false, valor: 10, nf: null,
  itens: itens.map(([sku, qtd]) => ({ sku, nome: sku, qtd, preco: 1, cancelado: false })), ...extra,
});
const nota = (id: string, emissao: string, itens: [string | null, number, string?][], extra: Partial<NotaEntrada> = {}): NotaEntrada => ({
  id, modelo: '55', numero: Number(id.replace(/\D/g, '')) || 1, serie: 1, emitenteCnpj: '111', emitenteNome: 'Fornecedor',
  destinatarioCnpj: '61163233000108', emissao, total: 0, origem: 'xml',
  itens: itens.map(([ean, qtd, codigo], i) => ({ n: i + 1, codigo: codigo ?? `C${i}`, ean, descricao: `item ${i}`, unidade: 'UN', qtd, valorUnit: 2 })), ...extra,
});
const base = (o: Partial<Dados>): Dados => ({ produtos: [], pedidos: [], notas: [], marcacoes: [], dePara: [], importacoes: [], ...o });

describe('calcular', () => {
  const produtos = [
    prod('A', { gtin: ['7890000000017'] }),
    prod('B', { gtin: ['7890000000024'] }),
    prod('KIT-AB', { tipo: 'kit', componentes: [{ sku: 'A', qtd: 1 }, { sku: 'B', qtd: 2 }] }),
    prod('A-X2', { tipo: 'kit', componentes: [{ sku: 'A', qtd: 2 }] }),
    prod('SORT', { tipo: 'kit_aleatorio' }),
  ];

  it('liga vendas à nota mais antiga (FIFO) e marca o que falta', () => {
    const r = calcular(base({
      produtos,
      pedidos: [pedido('p1', '2026-11-14 10:00:00', [['A', 3]]), pedido('p2', '2026-11-15 10:00:00', [['A', 4]])],
      notas: [nota('n2', '2026-11-05', [['7890000000017', 2]]), nota('n1', '2026-11-01', [['7890000000017', 4]])],
    }));
    const [l1, l2] = r.linhas;
    expect(l1.alocacoes.map((a) => [a.notaId, a.qtd])).toEqual([['n1', 3]]);
    expect(l2.alocacoes.map((a) => [a.notaId, a.qtd])).toEqual([['n1', 1], ['n2', 2]]);
    expect(l2.status).toBe('parcial');
    expect(r.totais).toMatchObject({ unidades: 7, cobertas: 6, semNota: 1 });
    expect(r.porSku.find((s) => s.sku === 'A')).toMatchObject({ vendido: 7, coberto: 6, semNota: 1, saldoNotas: 0 });
  });

  it('abre kits em componentes e resolve apelido -X1', () => {
    const r = calcular(base({
      produtos,
      pedidos: [pedido('p1', '2026-11-14 10:00:00', [['KIT-AB', 2], ['A-X2', 1], ['B-X1', 1]])],
    }));
    const soma = (sku: string) => r.linhas.filter((l) => l.sku === sku).reduce((s, l) => s + l.qtd, 0);
    expect(soma('A')).toBe(4);
    expect(soma('B')).toBe(5);
    expect(r.linhas.every((l) => !l.problema)).toBe(true);
  });

  it('ignora pedidos cancelados e itens cancelados', () => {
    const r = calcular(base({
      produtos,
      pedidos: [
        pedido('p1', '2026-11-14 10:00:00', [['A', 1]], { estado: 'ignore', estadoPlataforma: 'CANCELLED_NEED_INVOICE' }),
        pedido('p2', '2026-11-14 11:00:00', [['A', 1]], { estadoPlataforma: 'CANCELLED_INVOICE_UPLOADED' }),
        { ...pedido('p3', '2026-11-14 12:00:00', [['A', 2]]), itens: [{ sku: 'A', nome: 'A', qtd: 2, preco: 1, cancelado: true }] },
      ],
    }));
    expect(r.totais.cancelados).toBe(2);
    expect(r.totais.unidades).toBe(0);
  });

  it('marcação manual cobre antes das notas e não gasta saldo', () => {
    const r = calcular(base({
      produtos,
      pedidos: [pedido('p1', '2026-11-14 10:00:00', [['A', 3]])],
      notas: [nota('n1', '2026-11-01', [['7890000000017', 5]])],
      marcacoes: [{ id: 'm1', pedidoId: 'p1', sku: 'A', qtd: 2, motivo: 'estoque antigo', criadoEm: '2026-11-26' }],
    }));
    expect(r.linhas[0]).toMatchObject({ manual: 2, alocado: 1, status: 'coberta' });
    expect(r.ofertas[0].saldo).toBe(4);
  });

  it('só conta notas destinadas à LUXFORGE; outras ficam como referência', () => {
    const r = calcular(base({
      produtos,
      pedidos: [pedido('p1', '2026-11-14 10:00:00', [['A', 1]])],
      notas: [nota('n1', '2026-11-01', [['7890000000017', 5]], { destinatarioCnpj: '74220013000102' })],
    }));
    expect(r.linhas[0].status).toBe('sem_nota');
    expect(r.notasReferencia).toHaveLength(1);
  });

  it('item de nota sem GTIN conhecido vira pendência até ser ligado', () => {
    const d = base({
      produtos,
      pedidos: [pedido('p1', '2026-11-14 10:00:00', [['B', 12]])],
      notas: [nota('n1', '2026-11-01', [[null, 1, 'CX12']])],
    });
    expect(calcular(d).pendenciasNota).toHaveLength(1);
    d.dePara.push({ id: 'nota|111|CX12', tipo: 'nota', emitenteCnpj: '111', codigo: 'CX12', sku: 'B', fator: 12 });
    const r = calcular(d);
    expect(r.pendenciasNota).toHaveLength(0);
    expect(r.linhas[0].status).toBe('coberta');
  });

  it('kit aleatório e SKU desconhecido ficam pendentes', () => {
    const r = calcular(base({ produtos, pedidos: [pedido('p1', '2026-11-14 10:00:00', [['SORT', 1], ['ZZZ', 1]])] }));
    expect(r.linhas.map((l) => l.problema)).toEqual(['sem_composicao', 'sku_desconhecido']);
    expect(r.pedidos[0].status).toBe('pendente');
    expect(r.totais.pendentes).toBe(2);
  });

  it('marca quando a nota é posterior à venda', () => {
    const r = calcular(base({
      produtos,
      pedidos: [pedido('p1', '2026-11-14 10:00:00', [['A', 1]])],
      notas: [nota('n1', '2026-11-20', [['7890000000017', 1]])],
    }));
    expect(r.linhas[0].alocacoes[0].posterior).toBe(true);
  });
});
