import * as XLSX from 'xlsx';
import type { Resultado } from './core/motor';
import type { Dados } from './core/tipos';
import { hojeBRT, plataforma } from './util';

function baixar(wb: XLSX.WorkBook, nome: string) {
  XLSX.writeFile(wb, nome, { compression: true });
}

/** Produtos vendidos sem nota de entrada, no formato da planilha de pedido de nota à loja física. */
export function exportarDescobertos(r: Resultado, de?: string, ate?: string) {
  const dentro = (d: string) => (!de || d.slice(0, 10) >= de) && (!ate || d.slice(0, 10) <= ate);
  const linhas = r.linhas.filter((l) => dentro(l.data) && l.status !== 'pendente' && l.qtd - l.alocado - l.manual > 0);
  const porSku = new Map<string, number>();
  for (const l of linhas) porSku.set(l.sku, (porSku.get(l.sku) ?? 0) + l.qtd - l.alocado - l.manual);
  const prod = new Map(r.porSku.map((s) => [s.sku, s]));
  const itens = [...porSku.entries()]
    .sort((a, b) => (prod.get(a[0])?.nome ?? a[0]).localeCompare(prod.get(b[0])?.nome ?? b[0]))
    .map(([sku, qtd], i) => {
      const p = prod.get(sku)?.produto;
      const custo = p?.custo ?? 0;
      return {
        Item: i + 1,
        SKU: sku,
        Descrição: prod.get(sku)?.nome ?? sku,
        'GTIN/EAN': p?.gtin[0] ?? '',
        NCM: p?.ncm ?? '',
        Origem: p?.origem ?? '',
        'Unid.': 'UN',
        Qtd: qtd,
        'Custo unit. (UpSeller)': custo || '',
        'Valor total': custo ? Math.round(custo * qtd * 100) / 100 : '',
      };
    });
  const detalhe = linhas.map((l) => ({
    Data: l.data,
    Loja: plataforma(l.plataforma),
    Pedido: l.pedidoNumero,
    'SKU vendido': l.skuVendido,
    SKU: l.sku,
    Produto: l.nome,
    'Qtd sem nota': l.qtd - l.alocado - l.manual,
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(itens), 'Itens sem nota');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detalhe), 'Vendas sem nota');
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['Gerado pela Central de Vendas em ' + hojeBRT()],
      [`Período: ${de || 'início'} a ${ate || 'hoje'}`],
      ['Quantidades = unidades vendidas (kits abertos) que não foram cobertas por nota de entrada nem marcadas à mão.'],
      ['Custo = custo médio do UpSeller; vazio quando o UpSeller não tem custo.'],
    ]),
    'Observações',
  );
  baixar(wb, `nota-entrada-descobertos-${hojeBRT()}.xlsx`);
}

/** Cada venda com a nota de entrada que a cobriu (para o contador). */
export function exportarVinculos(r: Resultado) {
  const linhas = r.linhas.flatMap((l) => {
    const base = { Data: l.data, Loja: plataforma(l.plataforma), Pedido: l.pedidoNumero, SKU: l.sku, Produto: l.nome };
    const out: Record<string, unknown>[] = l.alocacoes.map((a) => ({
      ...base,
      Qtd: a.qtd,
      Situação: a.posterior ? 'coberta (nota posterior à venda)' : 'coberta',
      'Nota de entrada': `${a.modelo === '65' ? 'NFC-e' : 'NF-e'} ${a.notaNumero}`,
      Emitente: a.emitenteNome,
      'Item da nota': a.item,
      'Custo unit.': a.custoUnit,
    }));
    if (l.manual) out.push({ ...base, Qtd: l.manual, Situação: 'marcada à mão' });
    const falta = l.qtd - l.alocado - l.manual;
    if (falta > 0) out.push({ ...base, Qtd: falta, Situação: l.status === 'pendente' ? 'pendente de conferência' : 'sem nota' });
    return out;
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(linhas), 'Vendas x notas');
  baixar(wb, `vendas-x-notas-entrada-${hojeBRT()}.xlsx`);
}

export function exportarBackup(d: Dados) {
  const blob = new Blob([JSON.stringify({ origem: 'central-backup', versao: 1, criadoEm: new Date().toISOString(), dados: d })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `central-vendas-backup-${hojeBRT()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
