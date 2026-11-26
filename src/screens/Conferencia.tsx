import { useMemo, useState } from 'react';
import { useCentral } from '../estado';
import { Tabela, Vazio } from '../ui/comum';
import { cnpj, data, num, plataforma } from '../util';

function EscolherSku({ aoEscolher, comFator }: { aoEscolher: (sku: string, fator: number) => void; comFator?: boolean }) {
  const { dados } = useCentral();
  const [sku, setSku] = useState('');
  const [fator, setFator] = useState('1');
  const existe = dados.produtos.some((p) => p.sku === sku);
  return (
    <form
      className="inline"
      onSubmit={(e) => {
        e.preventDefault();
        if (existe) aoEscolher(sku, Number(fator) || 1);
      }}
    >
      <input list="lista-skus" placeholder="SKU do UpSeller" value={sku} onChange={(e) => setSku(e.target.value.trim())} aria-label="SKU" />
      {comFator && (
        <input className="curto" inputMode="numeric" value={fator} onChange={(e) => setFator(e.target.value)} title="Unidades por item da nota (caixa com 12 = 12)" aria-label="Fator" />
      )}
      <button className="primario" disabled={!existe}>
        Ligar
      </button>
    </form>
  );
}

export function Conferencia() {
  const { r, dados, ligar, desligar } = useCentral();

  const skusDesconhecidos = useMemo(() => {
    const m = new Map<string, { sku: string; nome: string; qtd: number; pedidos: Set<string>; plataforma: string; problema: string }>();
    for (const l of r.linhas) {
      if (!l.problema) continue;
      const v = m.get(l.sku) ?? { sku: l.sku, nome: l.nome, qtd: 0, pedidos: new Set(), plataforma: l.plataforma, problema: l.problema };
      v.qtd += l.qtd - l.manual;
      v.pedidos.add(l.pedidoNumero);
      m.set(l.sku, v);
    }
    return [...m.values()].filter((v) => v.qtd > 0);
  }, [r.linhas]);

  const ligacoes = [...dados.dePara].sort((a, b) => a.codigo.localeCompare(b.codigo));
  const nada = !r.pendenciasNota.length && !skusDesconhecidos.length;

  return (
    <div className="pilha">
      <datalist id="lista-skus">
        {dados.produtos
          .filter((p) => p.tipo === 'unico')
          .map((p) => (
            <option key={p.sku} value={p.sku}>
              {p.nome}
            </option>
          ))}
      </datalist>
      {nada && <Vazio>Nada para conferir agora.</Vazio>}

      {r.pendenciasNota.length > 0 && (
        <section>
          <h2>Itens de nota sem SKU ({r.pendenciasNota.length})</h2>
          <p className="nota-rodape">
            O código de barras da nota não bate com nenhum produto do UpSeller. Escolha o SKU uma vez e a Central lembra para as próximas notas desse emitente.
          </p>
          <Tabela>
            <thead>
              <tr>
                <th>Nota</th>
                <th>Item na nota</th>
                <th>EAN / código</th>
                <th>SKU</th>
              </tr>
            </thead>
            <tbody>
              {r.pendenciasNota.map((p) => (
                <tr key={p.notaId + p.item}>
                  <td className="nowrap">
                    {p.nota.modelo === '65' ? 'NFC-e' : 'NF-e'} {p.nota.numero} · {data(p.nota.emissao)}
                  </td>
                  <td>{p.descricao}</td>
                  <td className="mono">{p.ean ?? p.codigo}</td>
                  <td>
                    <EscolherSku comFator aoEscolher={(sku, fator) => ligar({ tipo: 'nota', emitenteCnpj: p.nota.emitenteCnpj, codigo: p.codigo, sku, fator })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        </section>
      )}

      {skusDesconhecidos.length > 0 && (
        <section>
          <h2>Vendas que a Central não conseguiu abrir ({skusDesconhecidos.length})</h2>
          <p className="nota-rodape">SKU do anúncio que não existe no UpSeller, ou kit sem composição (cliente escolhe). Ligue a um SKU ou marque o pedido à mão em Vendas.</p>
          <Tabela>
            <thead>
              <tr>
                <th>SKU vendido</th>
                <th>Produto</th>
                <th className="n">Unid.</th>
                <th>Pedidos</th>
                <th>Ligar a</th>
              </tr>
            </thead>
            <tbody>
              {skusDesconhecidos.map((s) => (
                <tr key={s.sku}>
                  <td className="mono">
                    {s.sku}
                    <div className="sku">{s.problema === 'sem_composicao' ? 'kit sem composição' : 'não está no UpSeller'}</div>
                  </td>
                  <td>{s.nome}</td>
                  <td className="n">{num(s.qtd)}</td>
                  <td>
                    {[...s.pedidos].join(', ')} · {plataforma(s.plataforma)}
                  </td>
                  <td>
                    {s.problema === 'sku_desconhecido' ? (
                      <EscolherSku aoEscolher={(sku) => ligar({ tipo: 'venda', emitenteCnpj: '*', codigo: s.sku, sku, fator: 1 })} />
                    ) : (
                      <a href="#/vendas">marcar em Vendas</a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        </section>
      )}

      {ligacoes.length > 0 && (
        <section>
          <h2>Ligações feitas</h2>
          <Tabela>
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Código</th>
                <th>Emitente</th>
                <th>SKU</th>
                <th className="n">Fator</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {ligacoes.map((m) => (
                <tr key={m.id}>
                  <td>{m.tipo === 'nota' ? 'Item de nota' : 'SKU vendido'}</td>
                  <td className="mono">{m.codigo}</td>
                  <td>{m.emitenteCnpj === '*' ? 'qualquer' : cnpj(m.emitenteCnpj)}</td>
                  <td className="mono">{m.sku}</td>
                  <td className="n">{m.fator}</td>
                  <td>
                    <button className="link" onClick={() => desligar(m.id)}>
                      Desfazer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        </section>
      )}
    </div>
  );
}
