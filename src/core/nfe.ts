import { XMLParser } from 'fast-xml-parser';
import type { ItemNota, NotaEntrada } from './tipos';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  removeNSPrefix: true,
  parseTagValue: false, // mantém códigos como texto (EAN com zeros, NCM)
  processEntities: false,
  isArray: (nome) => nome === 'det',
});

const texto = (v: unknown): string => (v === undefined || v === null ? '' : String(v).trim());
const numero = (v: unknown): number => {
  const n = Number(texto(v).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

export function soDigitos(s: string | null | undefined): string {
  return (s ?? '').replace(/\D/g, '');
}

/** EAN válido para comparação: só dígitos, sem zeros à esquerda; vazio/"SEM GTIN" vira null. */
export function normalizarEan(ean: string | null | undefined): string | null {
  const d = soDigitos(ean).replace(/^0+/, '');
  return d.length >= 8 ? d : null;
}

export class ErroNfe extends Error {}

/** Lê o XML de uma NF-e (modelo 55) ou NFC-e (65), com ou sem o envelope nfeProc. */
export function lerXmlNfe(xml: string): NotaEntrada {
  let raiz: Record<string, any>;
  try {
    raiz = parser.parse(xml);
  } catch (e) {
    throw new ErroNfe('Arquivo não é um XML válido.');
  }
  const nfe = raiz.nfeProc?.NFe ?? raiz.NFe;
  const inf = nfe?.infNFe;
  if (!inf) throw new ErroNfe('XML sem infNFe: não parece uma NF-e.');

  const ide = inf.ide ?? {};
  const emit = inf.emit ?? {};
  const dest = inf.dest ?? {};
  const chave = soDigitos(texto(inf['@Id'])) || soDigitos(texto(raiz.nfeProc?.protNFe?.infProt?.chNFe)) || null;
  const emissao = texto(ide.dhEmi || ide.dEmi).slice(0, 10);
  const dets: any[] = inf.det ?? [];

  const itens: ItemNota[] = dets.map((d, i) => {
    const p = d.prod ?? {};
    const ean = normalizarEan(texto(p.cEAN)) ?? normalizarEan(texto(p.cEANTrib));
    return {
      n: Number(texto(d['@nItem'])) || i + 1,
      codigo: texto(p.cProd),
      ean,
      descricao: texto(p.xProd),
      ncm: texto(p.NCM) || null,
      cfop: texto(p.CFOP) || null,
      unidade: texto(p.uCom) || 'UN',
      qtd: numero(p.qCom),
      valorUnit: numero(p.vUnCom),
    };
  });

  const modelo = texto(ide.mod) || '55';
  const numeroNf = Number(texto(ide.nNF)) || 0;
  const serie = Number(texto(ide.serie)) || 0;
  const emitenteCnpj = soDigitos(texto(emit.CNPJ || emit.CPF));
  return {
    id: chave && chave.length === 44 ? chave : `${emitenteCnpj}-${modelo}-${serie}-${numeroNf}`,
    modelo,
    numero: numeroNf,
    serie,
    chave: chave && chave.length === 44 ? chave : null,
    emitenteCnpj,
    emitenteNome: texto(emit.xFant) || texto(emit.xNome),
    destinatarioCnpj: soDigitos(texto(dest.CNPJ || dest.CPF)),
    emissao,
    total: numero(inf.total?.ICMSTot?.vNF),
    itens,
    origem: 'xml',
  };
}
