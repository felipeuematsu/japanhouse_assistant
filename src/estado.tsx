import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { calcular, type Resultado } from './core/motor';
import { processarArquivos, type ArquivoLido } from './core/carga';
import type { Dados, DePara, Marcacao, NotaEntrada } from './core/tipos';
import type { Colecao, Store } from './data/store';
import { vazio } from './data/store';
import { agoraISO, novoId } from './util';

interface Central {
  store: Store;
  dados: Dados;
  r: Resultado;
  carregando: boolean;
  erro: string | null;
  recarregar(): Promise<void>;
  importar(arquivos: ArquivoLido[]): Promise<string[]>;
  marcar(itens: { pedidoId: string; sku: string; qtd: number }[], motivo: string): Promise<void>;
  desmarcar(pedidoId: string, sku: string): Promise<void>;
  ligar(m: Omit<DePara, 'id'>): Promise<void>;
  desligar(id: string): Promise<void>;
  salvarNota(n: NotaEntrada): Promise<void>;
  removerNota(id: string): Promise<void>;
}

const Ctx = createContext<Central | null>(null);

export function useCentral(): Central {
  const c = useContext(Ctx);
  if (!c) throw new Error('fora do ProvedorCentral');
  return c;
}

export function ProvedorCentral({ store, children }: { store: Store; children: ReactNode }) {
  const [dados, setDados] = useState<Dados>(vazio());
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    setCarregando(true);
    try {
      setDados(await store.carregar());
      setErro(null);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setCarregando(false);
    }
  }, [store]);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  const r = useMemo(() => calcular(dados), [dados]);

  const salvar = useCallback(
    async <C extends Colecao>(c: C, docs: Dados[C]) => {
      await store.salvar(c, docs);
      setDados((d) => {
        const chave = (x: any) => (c === 'produtos' ? x.sku : x.id);
        const mapa = new Map((d[c] as any[]).map((x) => [chave(x), x]));
        for (const x of docs as any[]) mapa.set(chave(x), x);
        return { ...d, [c]: [...mapa.values()] };
      });
    },
    [store],
  );

  const remover = useCallback(
    async (c: Colecao, ids: string[]) => {
      await store.remover(c, ids);
      const fora = new Set(ids);
      setDados((d) => ({ ...d, [c]: (d[c] as any[]).filter((x) => !fora.has(c === 'produtos' ? x.sku : x.id)) }));
    },
    [store],
  );

  const valor: Central = {
    store,
    dados,
    r,
    carregando,
    erro,
    recarregar,
    async importar(arquivos) {
      const m = processarArquivos(arquivos, dados, agoraISO(), novoId);
      if (m.restaurar) {
        for (const c of Object.keys(m.restaurar) as Colecao[]) if (Array.isArray(m.restaurar[c])) await salvar(c, m.restaurar[c] as any);
      }
      if (m.produtos.length) await salvar('produtos', m.produtos);
      if (m.pedidos.length) await salvar('pedidos', m.pedidos);
      if (m.notas.length) await salvar('notas', m.notas);
      if (m.importacoes.length) await salvar('importacoes', m.importacoes);
      return [
        ...m.importacoes.map((i) => `${i.arquivo}: ${Object.entries(i.resumo).map(([k, v]) => `${k} ${v}`).join(', ')}`),
        ...m.avisos,
      ];
    },
    async marcar(itens, motivo) {
      const agora = agoraISO();
      const novas: Marcacao[] = itens.filter((i) => i.qtd > 0).map((i) => ({ id: `${i.pedidoId}|${i.sku}`, ...i, motivo, criadoEm: agora }));
      await salvar('marcacoes', novas);
    },
    async desmarcar(pedidoId, sku) {
      await remover('marcacoes', [`${pedidoId}|${sku}`]);
    },
    async ligar(m) {
      const id = `${m.tipo}|${m.emitenteCnpj}|${m.codigo}`;
      await salvar('dePara', [{ ...m, id }]);
    },
    async desligar(id) {
      await remover('dePara', [id]);
    },
    async salvarNota(n) {
      await salvar('notas', [n]);
    },
    async removerNota(id) {
      await remover('notas', [id]);
    },
  };

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
