import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Dados } from '../core/tipos';
import { COLECOES, idDe, vazio, type Colecao, type Store } from './store';

// Cada coleção é uma tabela (id text, dados jsonb). Ver supabase/migrations.
const TABELA: Record<Colecao, string> = {
  produtos: 'produtos',
  pedidos: 'pedidos',
  notas: 'notas_entrada',
  marcacoes: 'marcacoes',
  dePara: 'de_para',
  importacoes: 'importacoes',
};

const LOTE = 500;

export class SupabaseStore implements Store {
  modo = 'supabase' as const;
  constructor(public cliente: SupabaseClient) {}

  async carregar(): Promise<Dados> {
    const membro = await this.cliente.from('membros').select('email').limit(1);
    if (membro.error) throw new Error(membro.error.message);
    if (!membro.data.length) throw new Error('seu e-mail ainda não está liberado. Peça para incluir na tabela membros do Supabase.');
    const d = vazio();
    for (const c of COLECOES) {
      const linhas: any[] = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await this.cliente.from(TABELA[c]).select('dados').range(de, de + 999);
        if (error) throw new Error(`${TABELA[c]}: ${error.message}`);
        linhas.push(...data.map((x: { dados: unknown }) => x.dados));
        if (data.length < 1000) break;
      }
      (d as any)[c] = linhas;
    }
    return d;
  }

  async salvar<C extends Colecao>(colecao: C, docs: Dados[C]): Promise<void> {
    const linhas = (docs as any[]).map((doc) => ({ id: idDe(colecao, doc), dados: doc }));
    for (let i = 0; i < linhas.length; i += LOTE) {
      const { error } = await this.cliente.from(TABELA[colecao]).upsert(linhas.slice(i, i + LOTE));
      if (error) throw new Error(`${TABELA[colecao]}: ${error.message}`);
    }
  }

  async remover(colecao: Colecao, ids: string[]): Promise<void> {
    if (!ids.length) return;
    const { error } = await this.cliente.from(TABELA[colecao]).delete().in('id', ids);
    if (error) throw new Error(`${TABELA[colecao]}: ${error.message}`);
  }
}

export function criarCliente(): SupabaseClient | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !chave) return null;
  return createClient(url, chave, { auth: { persistSession: true, detectSessionInUrl: true } });
}
