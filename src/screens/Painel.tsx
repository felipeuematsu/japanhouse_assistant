import { useCentral } from '../estado';
import { Barra, Kpi, Tabela, Vazio } from '../ui/comum';
import { brl, dataHora, dataHoraISO, num, plataforma } from '../util';

export function Painel() {
  const { r, dados } = useCentral();
  const t = r.totais;
  if (!dados.pedidos.length) {
    return (
      <Vazio>
        Ainda não há vendas carregadas. Vá em <a href="#/importar">Importar</a> e envie o arquivo do UpSeller e as notas de entrada.
      </Vazio>
    );
  }

  const porLoja = new Map<string, { pedidos: number; valor: number; unidades: number; semNota: number }>();
  for (const p of r.pedidos) {
    if (p.status === 'cancelado') continue;
    const k = p.pedido.plataforma;
    const v = porLoja.get(k) ?? { pedidos: 0, valor: 0, unidades: 0, semNota: 0 };
    v.pedidos++;
    v.valor += p.pedido.valor;
    v.unidades += p.unidades;
    v.semNota += p.semNota;
    porLoja.set(k, v);
  }
  const datas = dados.pedidos.map((p) => p.criadoEm).sort();
  const ultimaImp = [...dados.importacoes].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))[0];
  const piores = r.porSku.filter((s) => s.semNota > 0).slice(0, 8);
  const pendencias = r.pendenciasNota.length + r.linhas.filter((l) => l.problema).length;

  return (
    <div className="pilha">
      <p className="lead">
        {num(t.pedidos)} pedidos válidos de {dataHora(datas[0]).slice(0, 10)} a {dataHora(datas.at(-1)).slice(0, 10)}. {num(t.cobertas + t.manuais)} de {num(t.unidades)} unidades
        vendidas já têm nota de entrada.
      </p>
      <div className="kpis">
        <Kpi rotulo="Unidades vendidas" valor={num(t.unidades)} detalhe={`${num(t.pedidos)} pedidos, ${num(t.cancelados)} cancelados fora`} />
        <Kpi rotulo="Com nota de entrada" valor={num(t.cobertas)} detalhe={t.manuais ? `+ ${num(t.manuais)} marcadas à mão` : 'por FIFO nas notas'} tom="bom" />
        <Kpi rotulo="Sem nota" valor={num(t.semNota)} detalhe={<a href="#/produtos">ver produtos</a>} tom={t.semNota ? 'ruim' : 'bom'} />
        <Kpi rotulo="Para conferir" valor={num(pendencias)} detalhe={<a href="#/conferencia">abrir conferência</a>} tom={pendencias ? 'alerta' : 'bom'} />
      </div>

      <section>
        <h2>Por loja</h2>
        <Tabela>
          <thead>
            <tr>
              <th>Loja</th>
              <th className="n">Pedidos</th>
              <th className="n">Valor</th>
              <th className="n">Unidades</th>
              <th className="n">Sem nota</th>
              <th>Cobertura</th>
            </tr>
          </thead>
          <tbody>
            {[...porLoja.entries()]
              .sort((a, b) => b[1].pedidos - a[1].pedidos)
              .map(([k, v]) => (
                <tr key={k}>
                  <td>{plataforma(k)}</td>
                  <td className="n">{num(v.pedidos)}</td>
                  <td className="n">{brl(v.valor)}</td>
                  <td className="n">{num(v.unidades)}</td>
                  <td className="n">{num(v.semNota)}</td>
                  <td className="col-barra">
                    <Barra valor={v.unidades - v.semNota} total={v.unidades} />
                  </td>
                </tr>
              ))}
          </tbody>
        </Tabela>
      </section>

      {piores.length > 0 && (
        <section>
          <h2>Produtos com mais unidades sem nota</h2>
          <Tabela>
            <thead>
              <tr>
                <th>Produto</th>
                <th className="n">Vendidas</th>
                <th className="n">Sem nota</th>
              </tr>
            </thead>
            <tbody>
              {piores.map((s) => (
                <tr key={s.sku}>
                  <td>
                    <div>{s.nome}</div>
                    <div className="sku">{s.sku}</div>
                  </td>
                  <td className="n">{num(s.vendido)}</td>
                  <td className="n forte">{num(s.semNota)}</td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        </section>
      )}

      {ultimaImp && (
        <p className="nota-rodape">
          Última importação: {ultimaImp.arquivo} em {dataHoraISO(ultimaImp.criadoEm)}.
        </p>
      )}
    </div>
  );
}
