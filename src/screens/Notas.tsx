import { Fragment, useMemo, useState } from 'react';
import { notaConta } from '../core/motor';
import { normalizarEan } from '../core/nfe';
import type { ItemNota, NotaEntrada } from '../core/tipos';
import { CNPJ_LUXFORGE } from '../core/tipos';
import { useCentral } from '../estado';
import { Tabela, Vazio } from '../ui/comum';
import { brl, cnpj, data, num } from '../util';
import { lerArquivos } from './Importar';

const LOJA_FISICA = { cnpj: '74220013000102', nome: 'Japan House Conveniências (loja física)' };

export function Notas() {
  const { dados, r, importar, removerNota } = useCentral();
  const [aberta, setAberta] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<string[]>([]);
  const [digitando, setDigitando] = useState(false);

  const usoPorItem = useMemo(() => {
    const m = new Map<string, { sku: string; qtd: number; saldo: number }>();
    for (const o of r.ofertas) m.set(`${o.notaId}#${o.item}`, { sku: o.sku, qtd: o.qtd, saldo: o.saldo });
    return m;
  }, [r.ofertas]);

  const notas = [...dados.notas].sort((a, b) => b.emissao.localeCompare(a.emissao));

  return (
    <div className="pilha">
      <div className="exportar">
        <label className="botao primario">
          Enviar XML de NF-e
          <input
            type="file"
            accept=".xml,.json"
            multiple
            hidden
            onChange={async (e) => {
              const arqs = await lerArquivos(e.target.files);
              setMsgs(await importar(arqs));
              e.target.value = '';
            }}
          />
        </label>
        <button onClick={() => setDigitando((v) => !v)}>{digitando ? 'Fechar' : 'Digitar cupom ou nota sem XML'}</button>
      </div>
      {msgs.length > 0 && (
        <ul className="aviso">
          {msgs.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      {digitando && <DigitarNota aoSalvar={() => setDigitando(false)} />}

      {!notas.length ? (
        <Vazio>Nenhuma nota de entrada ainda.</Vazio>
      ) : (
        <Tabela>
          <thead>
            <tr>
              <th>Emissão</th>
              <th>Nota</th>
              <th>Emitente</th>
              <th className="n">Itens</th>
              <th className="n">Total</th>
              <th className="n">Unid. usadas</th>
              <th>Conta para a LUXFORGE?</th>
            </tr>
          </thead>
          <tbody>
            {notas.map((n) => {
              const usadas = n.itens.reduce((s, it) => {
                const u = usoPorItem.get(`${n.id}#${it.n}`);
                return s + (u ? u.qtd - u.saldo : 0);
              }, 0);
              const total = n.itens.reduce((s, it) => s + (usoPorItem.get(`${n.id}#${it.n}`)?.qtd ?? 0), 0);
              return (
                <Fragment key={n.id}>
                  <tr className="clicavel" onClick={() => setAberta(aberta === n.id ? null : n.id)}>
                    <td className="nowrap">{data(n.emissao)}</td>
                    <td className="nowrap">
                      {n.modelo === '65' ? 'NFC-e' : n.modelo === 'SI' ? 'Saldo inicial' : 'NF-e'} {n.numero}
                      {n.serie ? `/${n.serie}` : ''}
                    </td>
                    <td>{n.emitenteNome}</td>
                    <td className="n">{n.itens.length}</td>
                    <td className="n">{brl(n.total)}</td>
                    <td className="n">
                      {num(usadas)} de {num(total)}
                    </td>
                    <td>{notaConta(n) ? 'Sim' : `Não (destino ${cnpj(n.destinatarioCnpj)})`}</td>
                  </tr>
                  {aberta === n.id && (
                    <tr className="detalhe">
                      <td colSpan={7}>
                        <table className="interna">
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Descrição na nota</th>
                              <th>EAN</th>
                              <th className="n">Qtd</th>
                              <th className="n">Valor unit.</th>
                              <th>SKU</th>
                              <th className="n">Usadas</th>
                            </tr>
                          </thead>
                          <tbody>
                            {n.itens.map((it) => {
                              const u = usoPorItem.get(`${n.id}#${it.n}`);
                              return (
                                <tr key={it.n}>
                                  <td>{it.n}</td>
                                  <td>{it.descricao}</td>
                                  <td className="mono">{it.ean ?? '—'}</td>
                                  <td className="n">
                                    {num(it.qtd)} {it.unidade}
                                  </td>
                                  <td className="n">{brl(it.valorUnit)}</td>
                                  <td className="mono">{u ? u.sku : <a href="#/conferencia">ligar SKU</a>}</td>
                                  <td className="n">{u ? `${num(u.qtd - u.saldo)} de ${num(u.qtd)}` : ''}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        <p className="nota-rodape">
                          Emitente {cnpj(n.emitenteCnpj)} · destinatário {cnpj(n.destinatarioCnpj)}
                          {n.chave ? ` · chave ${n.chave}` : ''}
                          {n.observacao ? ` · ${n.observacao}` : ''}
                        </p>
                        <button
                          className="perigo"
                          onClick={() => {
                            if (window.confirm(`Remover a nota ${n.numero} da Central? (o arquivo original não é apagado)`)) removerNota(n.id);
                          }}
                        >
                          Remover esta nota da Central
                        </button>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </Tabela>
      )}
    </div>
  );
}

interface LinhaForm {
  ean: string;
  descricao: string;
  qtd: string;
  valor: string;
}

function DigitarNota({ aoSalvar }: { aoSalvar: () => void }) {
  const { salvarNota } = useCentral();
  const [modelo, setModelo] = useState('65');
  const [numero, setNumero] = useState('');
  const [serie, setSerie] = useState('1');
  const [emissao, setEmissao] = useState('');
  const [emitCnpj, setEmitCnpj] = useState(LOJA_FISICA.cnpj);
  const [emitNome, setEmitNome] = useState(LOJA_FISICA.nome);
  const [chave, setChave] = useState('');
  const [linhas, setLinhas] = useState<LinhaForm[]>([{ ean: '', descricao: '', qtd: '1', valor: '' }]);
  const [erro, setErro] = useState('');

  const n = (s: string) => Number(s.replace(',', '.')) || 0;
  const total = linhas.reduce((s, l) => s + n(l.qtd) * n(l.valor), 0);

  async function salvar() {
    const validas = linhas.filter((l) => l.descricao.trim() && n(l.qtd) > 0);
    if (!numero || !emissao || !validas.length) {
      setErro('Preencha número, data e ao menos um item com descrição e quantidade.');
      return;
    }
    const emit = emitCnpj.replace(/\D/g, '');
    const ch = chave.replace(/\D/g, '');
    const itens: ItemNota[] = validas.map((l, i) => ({
      n: i + 1,
      codigo: l.ean.trim() || `item${i + 1}`,
      ean: normalizarEan(l.ean),
      descricao: l.descricao.trim(),
      unidade: 'UN',
      qtd: n(l.qtd),
      valorUnit: n(l.valor),
    }));
    const nota: NotaEntrada = {
      id: ch.length === 44 ? ch : `${emit}-${modelo}-${Number(serie) || 0}-${Number(numero)}`,
      modelo,
      numero: Number(numero),
      serie: Number(serie) || 0,
      chave: ch.length === 44 ? ch : null,
      emitenteCnpj: emit,
      emitenteNome: emitNome.trim(),
      destinatarioCnpj: CNPJ_LUXFORGE,
      emissao,
      total: Math.round(total * 100) / 100,
      itens,
      origem: 'manual',
      observacao: 'Digitada na Central',
    };
    await salvarNota(nota);
    aoSalvar();
  }

  const mudar = (i: number, campo: keyof LinhaForm, v: string) => setLinhas((ls) => ls.map((l, j) => (j === i ? { ...l, [campo]: v } : l)));

  return (
    <div className="cartao">
      <h3>Digitar nota de entrada</h3>
      <p className="nota-rodape">Use para cupom NFC-e ou nota sem XML. O destinatário fica como LUXFORGE.</p>
      <div className="grade-form">
        <label>
          Tipo
          <select value={modelo} onChange={(e) => setModelo(e.target.value)}>
            <option value="65">NFC-e (cupom)</option>
            <option value="55">NF-e</option>
          </select>
        </label>
        <label>
          Número <input inputMode="numeric" value={numero} onChange={(e) => setNumero(e.target.value)} />
        </label>
        <label>
          Série <input inputMode="numeric" value={serie} onChange={(e) => setSerie(e.target.value)} />
        </label>
        <label>
          Emissão <input type="date" value={emissao} onChange={(e) => setEmissao(e.target.value)} />
        </label>
        <label>
          CNPJ do emitente <input value={emitCnpj} onChange={(e) => setEmitCnpj(e.target.value)} />
        </label>
        <label>
          Emitente <input value={emitNome} onChange={(e) => setEmitNome(e.target.value)} />
        </label>
        <label className="largo">
          Chave de acesso (se houver) <input inputMode="numeric" value={chave} onChange={(e) => setChave(e.target.value)} />
        </label>
      </div>
      <table className="interna">
        <thead>
          <tr>
            <th>Código de barras</th>
            <th>Descrição</th>
            <th className="n">Qtd</th>
            <th className="n">Valor unit.</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, i) => (
            <tr key={i}>
              <td>
                <input inputMode="numeric" value={l.ean} onChange={(e) => mudar(i, 'ean', e.target.value)} aria-label="Código de barras" />
              </td>
              <td>
                <input value={l.descricao} onChange={(e) => mudar(i, 'descricao', e.target.value)} aria-label="Descrição" />
              </td>
              <td>
                <input className="curto" inputMode="decimal" value={l.qtd} onChange={(e) => mudar(i, 'qtd', e.target.value)} aria-label="Quantidade" />
              </td>
              <td>
                <input className="curto" inputMode="decimal" value={l.valor} onChange={(e) => mudar(i, 'valor', e.target.value)} aria-label="Valor unitário" />
              </td>
              <td>
                <button className="link" onClick={() => setLinhas((ls) => ls.filter((_, j) => j !== i))} aria-label="Remover item">
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="exportar">
        <button onClick={() => setLinhas((ls) => [...ls, { ean: '', descricao: '', qtd: '1', valor: '' }])}>+ Item</button>
        <span>Total {brl(total)}</span>
        <button className="primario" onClick={salvar}>
          Salvar nota
        </button>
      </div>
      {erro && <p className="aviso">{erro}</p>}
    </div>
  );
}
