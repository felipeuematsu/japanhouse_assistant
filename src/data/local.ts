import type { Dados } from '../core/tipos';
import { COLECOES, idDe, vazio, type Colecao, type Store } from './store';

// Modo local: guarda tudo no IndexedDB deste navegador. Serve para testar antes do Supabase.
const DB = 'central-vendas-jh';
const STORE = 'colecoes';

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
}

async function ler(colecao: Colecao): Promise<any[]> {
  const db = await abrir();
  return new Promise((ok, erro) => {
    const r = db.transaction(STORE).objectStore(STORE).get(colecao);
    r.onsuccess = () => ok((r.result as any[]) ?? []);
    r.onerror = () => erro(r.error);
  });
}

async function gravar(colecao: Colecao, docs: any[]): Promise<void> {
  const db = await abrir();
  return new Promise((ok, erro) => {
    const t = db.transaction(STORE, 'readwrite');
    t.objectStore(STORE).put(docs, colecao);
    t.oncomplete = () => ok();
    t.onerror = () => erro(t.error);
  });
}

export class LocalStore implements Store {
  modo = 'local' as const;

  async carregar(): Promise<Dados> {
    const d = vazio();
    for (const c of COLECOES) (d as any)[c] = await ler(c);
    return d;
  }

  async salvar<C extends Colecao>(colecao: C, docs: Dados[C]): Promise<void> {
    const atuais = new Map((await ler(colecao)).map((x) => [idDe(colecao, x), x]));
    for (const doc of docs as any[]) atuais.set(idDe(colecao, doc), doc);
    await gravar(colecao, [...atuais.values()]);
  }

  async remover(colecao: Colecao, ids: string[]): Promise<void> {
    const fora = new Set(ids);
    await gravar(colecao, (await ler(colecao)).filter((x) => !fora.has(idDe(colecao, x))));
  }
}
