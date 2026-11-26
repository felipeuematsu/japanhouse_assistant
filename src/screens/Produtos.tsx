import { useMemo, useState } from 'react';
import { useCentral } from '../estado';
import { Barra, Tabela, Vazio } from '../ui/comum';
import { num } from '../util';

export function Produtos() {
  const { r } = useCentral();
  const [soFalta, setSoFalta] = useState(true);
  const [busca, setBusca] = useState('');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');

  const lista = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return r.porSku.filter(
      (s) => s.vendido > 0 && (!soFalta || s.semNota + s.pendente > 0) && (!b || s.sku.toLowerCase().includes(b) || s.nome.toLowerCase().includes(b)),
    );
  }, [r.porSku, soFalta, busca]);

  if (!r.linhas.length) return <Vazio>Nenhuma venda carregada.</Vazio>;
  const totalFalta = lista.reduce((s, x) => s + x.semNota, 0);

  return (
    <div className="pilha">
      <p className="lead">
        Cada linha soma as unidades vendidas do produto (kits já abertos). {num(totalFalta)} unidades da lista estão sem nota de entrada.
      </p>
      <div className="filtros">
        <label className="check">
          <input type="checkbox" checked={soFalta} onChange={(e) => setSoFalta(e.target.checked)} /> Só produtos com falta
        </label>
        <input type="search" placeholder="SKU ou produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      <div className="exportar">
        <span>Exportar unidades sem nota para pedir a nota de entrada:</span>
        <label>
          De <input type="date" value={de} onChange={(e) => setDe(e.target.value)} />
        </label>
        <label>
          Até <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
        </label>
        <button className="primario" onClick={() => import('../exportar').then((m) => m.exportarDescobertos(r, de || undefined, ate || undefined))}>
          Baixar planilha (.xlsx)
        </button>
        <button onClick={() => import('../exportar').then((m) => m.exportarVinculos(r))}>Vendas × notas (para o contador)</button>
      </div>
      <Tabela>
        <thead>
          <tr>
            <th>Produto</th>
            <th className="n">Vendidas</th>
            <th className="n">Com nota</th>
            <th className="n">À mão</th>
            <th className="n">Sem nota</th>
            <th className="n">Saldo nas notas</th>
            <th>Notas usadas</th>
            <th>Cobertura</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((s) => (
            <tr key={s.sku}>
              <td>
                <div>{s.nome}</div>
                <div className="sku">
                  {s.sku}
                  {s.produto?.gtin[0] ? ` · ${s.produto.gtin[0]}` : ''}
                </div>
              </td>
              <td className="n">{num(s.vendido)}</td>
              <td className="n">{num(s.coberto)}</td>
              <td className="n">{s.manual ? num(s.manual) : ''}</td>
              <td className="n forte">
                {s.semNota ? num(s.semNota) : ''}
                {s.pendente ? <div className="sku">{s.pendente} a conferir</div> : null}
              </td>
              <td className="n">{s.saldoNotas ? num(s.saldoNotas) : ''}</td>
              <td>{s.notas.join(', ')}</td>
              <td className="col-barra">
                <Barra valor={s.coberto + s.manual} total={s.vendido} />
              </td>
            </tr>
          ))}
        </tbody>
      </Tabela>
    </div>
  );
}
