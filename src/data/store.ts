import type { Dados } from '../core/tipos';

export type Colecao = keyof Dados;
export const COLECOES: Colecao[] = ['produtos', 'pedidos', 'notas', 'marcacoes', 'dePara', 'importacoes'];

/** Chave de cada documento dentro da coleção. */
export function idDe(colecao: Colecao, doc: any): string {
  return colecao === 'produtos' ? doc.sku : doc.id;
}

export interface Store {
  modo: 'local' | 'supabase';
  carregar(): Promise<Dados>;
  salvar<C extends Colecao>(colecao: C, docs: Dados[C]): Promise<void>;
  remover(colecao: Colecao, ids: string[]): Promise<void>;
}

export const vazio = (): Dados => ({ produtos: [], pedidos: [], notas: [], marcacoes: [], dePara: [], importacoes: [] });
