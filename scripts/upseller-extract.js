// Extração de pedidos e produtos do UpSeller para a Central de Vendas.
// Rodar no console de uma aba logada em app.upseller.com (no Brave).
// Só LÊ dados. Não traz nome, CPF nem endereço do comprador.
// Uso: const dados = await extrairUpSeller({ desde: '2026-11-13' }); baixarJson(dados);
async function extrairUpSeller({ desde = '2026-11-13', comNotaDeSaida = true, concorrencia = 4 } = {}) {
  const post = (url, body) =>
    fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
  const get = (url) => fetch(url).then((r) => r.json());

  // Pedidos: a tela usa corpo form-urlencoded; JSON ignora a página e o período
  const postForm = (url, campos) =>
    fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(campos).toString() }).then((r) => r.json());
  const ate = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); // hoje em BRT
  const pedidosBrutos = [];
  for (let page = 1; ; page++) {
    const r = await postForm('/api/order/index', {
      timeType: '0', startTime: desde + ' 00:00:00', endTime: ate + ' 23:59:59',
      searchType: '0', searchValue: '', sortName: '0', sortValue: '0', orderState: '', isVoided: '',
      pageNum: String(page), pageSize: '300',
    });
    if (r.code !== 0) throw new Error('UpSeller /api/order/index: ' + r.msg);
    const lista = r.data.list || [];
    pedidosBrutos.push(...lista);
    if (lista.length < 300 || pedidosBrutos.length >= r.data.total) break;
  }
  const filtrados = pedidosBrutos.filter((o) => (o.orderCreateTime || '').slice(0, 10) >= desde);

  const pedidos = filtrados.map((o) => ({
    id: o.idStr,
    plataforma: o.platform,
    loja: o.shopName,
    numero: o.orderNumber || o.orderId,
    criadoEm: o.orderCreateTime,
    pagoEm: o.orderPayTime,
    estado: o.orderState,
    estadoPlataforma: o.orderStatePlatform,
    cancelado: o.isVoided === 1 || o.orderState === 'cancelled',
    valor: Number(o.orderAmount || 0),
    nf: null,
    itens: (o.orderItemList || []).map((i) => ({
      sku: i.variationSku || i.productSku,
      nome: i.productName,
      qtd: Number(i.productCount || 0),
      preco: Number(i.price || 0),
      cancelado: i.isCancel === 1,
    })),
  }));

  if (comNotaDeSaida) {
    let idx = 0;
    const worker = async () => {
      while (idx < pedidos.length) {
        const p = pedidos[idx++];
        try {
          const d = (await get('/api/order/detail?id=' + p.id)).data || {};
          const inv = d.orderInvoice;
          if (inv && inv.invoiceNumber) {
            p.nf = { numero: Number(inv.invoiceNumber), serie: Number(inv.seriesNumber), status: inv.invoiceStatus, chave: inv.invoiceKey || null };
          }
        } catch (e) {
          p.nfErro = String(e);
        }
      }
    };
    await Promise.all(Array.from({ length: concorrencia }, worker));
  }

  // Produtos do armazém (únicos e KITs)
  const armazem = '29449731985860946';
  const lerLista = async (url) => {
    const out = [];
    for (let page = 1; ; page++) {
      const r = await post(url, { searchType: '1', warehouseId: armazem, sortName: '0', sortValue: '0', pageNum: page, pageSize: 300 });
      if (r.code !== 0) throw new Error('UpSeller ' + url + ': ' + r.msg);
      const lista = r.data.list || [];
      out.push(...lista);
      if (lista.length < 300 || out.length >= r.data.total) break;
    }
    return out;
  };
  const unicos = await lerLista('/api/warehouse-sku/list');
  const kits = await lerLista('/api/warehouse-sku/group-list');
  const produto = (w) => ({
    sku: w.sku,
    nome: w.skuTitle || '',
    gtin: w.gtinCode || null,
    custo: Number(w.costPrice || 0),
    ativo: w.saleStatus === 0,
    tipo: w.isGroup === 1 ? 'kit' : w.isGroup === 2 ? 'kit_aleatorio' : 'unico',
    componentes: (w.groupVOS || []).map((v) => ({ sku: v.varSku, qtd: Number(v.num || 1) })),
  });
  const vistos = new Set();
  const produtos = [];
  for (const w of [...unicos, ...kits]) {
    if (vistos.has(w.sku)) continue;
    vistos.add(w.sku);
    produtos.push(produto(w));
  }

  return { versao: 1, origem: 'upseller', extraidoEm: new Date().toISOString(), desde, pedidos, produtos };
}

// Baixa o resultado como arquivo .json para enviar na tela Importar da Central.
function baixarJson(dados, nome) {
  const blob = new Blob([JSON.stringify(dados)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome || `upseller-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
