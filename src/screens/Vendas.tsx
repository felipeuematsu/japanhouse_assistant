import { Fragment, useMemo, useState } from 'react';
import type { LinhaVenda, ResumoPedido, StatusPedido } from '../core/motor';
import { useCentral } from '../estado';
import { Chip, Tabela, Vazio } from '../ui/comum';
import { brl, dataHora, num, plataforma } from '../util';

const FILTROS: { v: '' | StatusPedido | 'falta'; rotulo: string }[] = [
  { v: '', rotulo: 'Todos' },
  { v: 'falta', rotulo: 'Com unidades sem nota' },
  { v: 'coberto', rotulo: 'Com nota' },
  { v: 'manual', rotulo: 'Marcados à mão' },
  { v: 'pendente', rotulo: 'Para conferir' },
  { v: 'cancelado', rotulo: 'Cancelados' },
];

export function Vendas() {
  const { r, dados, marcar, desmarcar } = useCentral();
  const [loja, setLoja] = useState('');
  const [status, setStatus] = useState<(typeof FILTROS)[number]['v']>('');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState<string | null>(null);
  const [selecao, setSelecao] = useState<Set<string>>(new Set());
  const [motivo, setMotivo] = useState('');
  const [msg, setMsg] = useState('');
  const [editando, setEditando] = useState<{ chave: string; texto: string } | null>(null);

  const lojas = useMemo(() => [...new Set(dados.pedidos.map((p) => p.plataforma))].sort(), [dados.pedidos]);
  const marcados = useMemo(() => new Map(dados.marcacoes.map((m) => [`${m.pedidoId}|${m.sku}`, m])), [dados.marcacoes]);

  const lista = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return r.pedidos.filter((p) => {
      if (loja && p.pedido.plataforma !== loja) return false;
      const d = p.pedido.criadoEm.slice(0, 10);
      if (de && d < de) return false;
      if (ate && d > ate) return false;
      if (status === 'falta' ? p.semNota <= 0 || p.status === 'cancelado' : status && p.status !== status) return false;
      if (b && !(p.pedido.numero.toLowerCase().includes(b) || p.linhas.some((l) => l.sku.toLowerCase().includes(b) || l.nome.toLowerCase().includes(b))))
        return false;
      return true;
    });
  }, [r.pedidos, loja, status, de, ate, busca]);

  const alternar = (id: string) =>
    setSelecao((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const faltaDe = (l: LinhaVenda) => l.qtd - l.alocado - l.manual;

  async function marcarSelecionados() {
    if (!motivo.trim()) {
      setMsg('Escreva o motivo antes de marcar (ex.: "estoque antigo, NF 15015").');
      return;
    }
    const itens: { pedidoId: string; sku: string; qtd: number }[] = [];
    for (const p of r.pedidos) {
      if (!selecao.has(p.pedido.id)) continue;
      const porSku = new Map<string, number>();
      for (const l of p.linhas) porSku.set(l.sku, (porSku.get(l.sku) ?? 0) + l.manual + faltaDe(l));
      for (const [sku, qtd] of porSku) if (qtd > 0) itens.push({ pedidoId: p.pedido.id, sku, qtd });
    }
    await marcar(itens, motivo.trim());
    setMsg(`${selecao.size} pedido(s) marcados como "já tinha nota".`);
    setSelecao(new Set());
  }

  async function marcarLinha(p: ResumoPedido, sku: string, texto: string) {
    if (!texto.trim()) return;
    const qtd = p.linhas.filter((l) => l.sku === sku).reduce((s, l) => s + l.manual + faltaDe(l), 0);
    await marcar([{ pedidoId: p.pedido.id, sku, qtd }], texto.trim());
    setEditando(null);
  }

  if (!dados.pedidos.length) return <Vazio>Nenhum pedido importado ainda.</Vazio>;

  return (
    <div className="pilha">
      <div className="filtros">
        <select value={loja} onChange={(e) => setLoja(e.target.value)} aria-label="Loja">
          <option value="">Todas as lojas</option>
          {lojas.map((l) => (
            <option key={l} value={l}>
              {plataforma(l)}
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Situação">
          {FILTROS.map((f) => (
            <option key={f.v} value={f.v}>
              {f.rotulo}
            </option>
          ))}
        </select>
        <label>
          De <input type="date" value={de} onChange={(e) => setDe(e.target.value)} />
        </label>
        <label>
          Até <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
        </label>
        <input type="search" placeholder="Pedido, SKU ou produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>

      {selecao.size > 0 && (
        <div className="acao-lote">
          <strong>{selecao.size} selecionado(s)</strong>
          <input placeholder="Motivo (obrigatório)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <button className="primario" onClick={marcarSelecionados}>
            Marcar "já tinha nota"
          </button>
          <button onClick={() => setSelecao(new Set())}>Limpar</button>
        </div>
      )}
      {msg && <p className="aviso">{msg}</p>}

      <p className="contagem">{num(lista.length)} pedidos</p>
      <Tabela>
        <thead>
          <tr>
            <th aria-label="Selecionar"></th>
            <th>Data</th>
            <th>Loja</th>
            <th>Pedido</th>
            <th>Produtos</th>
            <th className="n">Valor</th>
            <th>NF-e venda</th>
            <th>Nota de entrada</th>
          </tr>
        </thead>
        <tbody>
          {lista.slice(0, 400).map((p) => (
            <Fragment key={p.pedido.id}>
              <tr className={`clicavel ${aberto === p.pedido.id ? 'aberto' : ''}`} onClick={() => setAberto(aberto === p.pedido.id ? null : p.pedido.id)}>
                <td onClick={(e) => e.stopPropagation()}>
                  {p.status !== 'cancelado' && (
                    <input type="checkbox" checked={selecao.has(p.pedido.id)} onChange={() => alternar(p.pedido.id)} aria-label={`Selecionar pedido ${p.pedido.numero}`} />
                  )}
                </td>
                <td className="nowrap">{dataHora(p.pedido.criadoEm)}</td>
                <td>{plataforma(p.pedido.plataforma)}</td>
                <td className="mono">{p.pedido.numero}</td>
                <td className="produtos-resumo">
                  {p.pedido.itens.map((i) => `${i.qtd}× ${i.nome}`).join(' · ')}
                </td>
                <td className="n">{brl(p.pedido.valor)}</td>
                <td className="nowrap">{p.pedido.nf ? `${p.pedido.nf.numero}/${p.pedido.nf.serie}` : '—'}</td>
                <td>
                  <Chip status={p.status} />
                </td>
              </tr>
              {aberto === p.pedido.id && (
                <tr className="detalhe">
                  <td colSpan={8}>
                    {p.status === 'cancelado' ? (
                      <p>Pedido cancelado ({p.pedido.estadoPlataforma || p.pedido.estado}); não entra na conta.</p>
                    ) : (
                      <table className="interna">
                        <thead>
                          <tr>
                            <th>SKU</th>
                            <th>Produto</th>
                            <th className="n">Qtd</th>
                            <th>Coberto por</th>
                            <th>Situação</th>
                            <th></th>
                          </tr>
                        </thead>
                        <tbody>
                          {p.linhas.map((l) => {
                            const m = marcados.get(`${l.pedidoId}|${l.sku}`);
                            return (
                              <tr key={l.chave}>
                                <td className="mono">
                                  {l.sku}
                                  {l.skuVendido !== l.sku && <div className="sku">de {l.skuVendido}</div>}
                                </td>
                                <td>{l.nome}</td>
                                <td className="n">{l.qtd}</td>
                                <td>
                                  {l.alocacoes.map((a) => (
                                    <div key={a.notaId + a.item}>
                                      {a.qtd}× {a.modelo === '65' ? 'NFC-e' : 'NF-e'} {a.notaNumero}
                                      {a.posterior && <span className="tag">nota posterior</span>}
                                    </div>
                                  ))}
                                  {m && (
                                    <div>
                                      {l.manual}× à mão: {m.motivo}
                                    </div>
                                  )}
                                  {l.problema === 'sku_desconhecido' && <div>SKU não está no UpSeller</div>}
                                  {l.problema === 'sem_composicao' && <div>Kit sem composição (cliente escolhe)</div>}
                                </td>
                                <td>
                                  <Chip status={l.status} />
                                </td>
                                <td className="nowrap">
                                  {m ? (
                                    <button className="link" onClick={() => desmarcar(l.pedidoId, l.sku)}>
                                      Desfazer marcação
                                    </button>
                                  ) : faltaDe(l) > 0 && editando?.chave === l.chave ? (
                                    <form
                                      className="inline"
                                      onSubmit={(e) => {
                                        e.preventDefault();
                                        marcarLinha(p, l.sku, editando.texto);
                                      }}
                                    >
                                      <input
                                        autoFocus
                                        placeholder="Motivo"
                                        value={editando.texto}
                                        onChange={(e) => setEditando({ chave: l.chave, texto: e.target.value })}
                                      />
                                      <button className="primario" disabled={!editando.texto.trim()}>
                                        Salvar
                                      </button>
                                      <button type="button" onClick={() => setEditando(null)}>
                                        Cancelar
                                      </button>
                                    </form>
                                  ) : faltaDe(l) > 0 ? (
                                    <button className="link" onClick={() => setEditando({ chave: l.chave, texto: motivo })}>
                                      Já tinha nota
                                    </button>
                                  ) : null}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </Tabela>
      {lista.length > 400 && <p className="nota-rodape">Mostrando 400 de {num(lista.length)}. Use os filtros para achar o resto.</p>}
    </div>
  );
}
