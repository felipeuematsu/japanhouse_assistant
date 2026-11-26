import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lerXmlNfe, normalizarEan, ErroNfe } from '../src/core/nfe';

const xml = readFileSync(new URL('./fixtures/nfe-exemplo.xml', import.meta.url), 'utf8');

describe('lerXmlNfe', () => {
  it('lê cabeçalho e itens', () => {
    const n = lerXmlNfe(xml);
    expect(n.id).toBe('35990100000000000191550010000001231000000010');
    expect(n.modelo).toBe('55');
    expect(n.numero).toBe(123);
    expect(n.serie).toBe(1);
    expect(n.emitenteCnpj).toBe('00000000000191');
    expect(n.destinatarioCnpj).toBe('61163233000108');
    expect(n.emissao).toBe('2026-11-10');
    expect(n.total).toBe(73);
    expect(n.itens).toHaveLength(2);
    expect(n.itens[0]).toMatchObject({ n: 1, codigo: 'A1', ean: '7890000000017', qtd: 10, valorUnit: 2.5, ncm: '19023000' });
    expect(n.itens[1].ean).toBeNull();
    expect(n.itens[1].unidade).toBe('CX');
  });

  it('aceita NF-e sem o envelope nfeProc e com um item só', () => {
    const so = xml.replace(/<\/?nfeProc[^>]*>/g, '').replace(/<protNFe>.*<\/protNFe>/s, '').replace(/<det nItem="2">.*?<\/det>/s, '');
    const n = lerXmlNfe(so);
    expect(n.itens).toHaveLength(1);
    expect(n.chave).toBe('35990100000000000191550010000001231000000010');
  });

  it('recusa arquivo que não é NF-e', () => {
    expect(() => lerXmlNfe('<html></html>')).toThrow(ErroNfe);
  });
});

describe('normalizarEan', () => {
  it('tira zeros à esquerda e ignora SEM GTIN', () => {
    expect(normalizarEan('0000049843330')).toBe('49843330');
    expect(normalizarEan('SEM GTIN')).toBeNull();
    expect(normalizarEan('123')).toBeNull();
  });
});
