// Junta arquivos importados (JSON do UpSeller, XML de NF-e, JSON de notas, backup) aos dados existentes.
import { lerXmlNfe } from './nfe';
import { ehArquivoNotas, ehArquivoUpSeller, mesclarProduto, normalizarPedido, normalizarProduto } from './importar';
import type { Dados, Importacao, NotaEntrada, Pedido, Produto } from './tipos';

export interface ArquivoLido {
  nome: string;
  texto: string;
}

export interface Mudancas {
  produtos: Produto[];
  pedidos: Pedido[];
  notas: NotaEntrada[];
  importacoes: Importacao[];
  restaurar?: Dados;
  avisos: string[];
}

export function processarArquivos(arquivos: ArquivoLido[], atual: Dados, agora: string, novoId: () => string): Mudancas {
  const m: Mudancas = { produtos: [], pedidos: [], notas: [], importacoes: [], avisos: [] };
  const produtosAtuais = new Map(atual.produtos.map((p) => [p.sku, p]));
  const pedidosAtuais = new Set(atual.pedidos.map((p) => p.id));
  const notasAtuais = new Set(atual.notas.map((n) => n.id));

  for (const a of arquivos) {
    const reg = (origem: string, resumo: Importacao['resumo']) =>
      m.importacoes.push({ id: novoId(), origem, arquivo: a.nome, criadoEm: agora, resumo });
    try {
      if (/\.xml$/i.test(a.nome) || a.texto.trimStart().startsWith('<')) {
        const n = lerXmlNfe(a.texto);
        m.notas.push(n);
        reg('xml', { nota: n.numero, itens: n.itens.length, nova: notasAtuais.has(n.id) ? 'não (atualizada)' : 'sim' });
        continue;
      }
      const j = JSON.parse(a.texto);
      if (ehArquivoUpSeller(j)) {
        const prods = j.produtos.map(normalizarProduto).filter((p) => p.sku);
        for (const p of prods) m.produtos.push(mesclarProduto(produtosAtuais.get(p.sku), p));
        const peds = j.pedidos.map(normalizarPedido).filter((p) => p.id);
        m.pedidos.push(...peds);
        reg('upseller', {
          pedidos: peds.length,
          novos: peds.filter((p) => !pedidosAtuais.has(p.id)).length,
          produtos: prods.length,
          extraidoEm: j.extraidoEm,
        });
      } else if (ehArquivoNotas(j)) {
        m.notas.push(...j.notas);
        reg('notas', { notas: j.notas.length, novas: j.notas.filter((n) => !notasAtuais.has(n.id)).length });
      } else if (j && j.origem === 'central-backup' && j.dados) {
        m.restaurar = j.dados as Dados;
        reg('backup', { pedidos: j.dados.pedidos?.length ?? 0, notas: j.dados.notas?.length ?? 0 });
      } else {
        m.avisos.push(`${a.nome}: formato não reconhecido.`);
      }
    } catch (e) {
      m.avisos.push(`${a.nome}: ${(e as Error).message}`);
    }
  }
  return m;
}
