import { useEffect, useMemo, useState } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { LocalStore } from './data/local';
import { SupabaseStore, criarCliente } from './data/supabase';
import { ProvedorCentral, useCentral } from './estado';
import { Conferencia } from './screens/Conferencia';
import { Importar } from './screens/Importar';
import { Notas } from './screens/Notas';
import { Painel } from './screens/Painel';
import { Produtos } from './screens/Produtos';
import { Vendas } from './screens/Vendas';

const TELAS = [
  { rota: 'painel', titulo: 'Painel', C: Painel },
  { rota: 'vendas', titulo: 'Vendas', C: Vendas },
  { rota: 'produtos', titulo: 'Produtos vendidos', C: Produtos },
  { rota: 'notas', titulo: 'Notas de entrada', C: Notas },
  { rota: 'conferencia', titulo: 'Conferência', C: Conferencia },
  { rota: 'importar', titulo: 'Importar', C: Importar },
] as const;

function useRota(): string {
  const ler = () => location.hash.replace(/^#\/?/, '').split(/[?&]/)[0] || 'painel';
  const [rota, setRota] = useState(ler);
  useEffect(() => {
    const f = () => setRota(ler());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return rota;
}

function Moldura({ sair }: { sair?: () => void }) {
  const rota = useRota();
  const { carregando, erro, store, r, recarregar } = useCentral();
  const tela = TELAS.find((t) => t.rota === rota) ?? TELAS[0];
  const pend = r.pendenciasNota.length + r.linhas.filter((l) => l.problema).length;
  return (
    <div className="app">
      <header className="topo">
        <div className="marca">
          <span className="selo" aria-hidden>
            JH
          </span>
          <div>
            <div className="marca-nome">Central de Vendas</div>
            <div className="marca-sub">Japan House</div>
          </div>
        </div>
        <nav>
          {TELAS.map((t) => (
            <a key={t.rota} href={`#/${t.rota}`} className={t.rota === tela.rota ? 'ativo' : ''}>
              {t.titulo}
              {t.rota === 'conferencia' && pend > 0 && <span className="contador">{pend}</span>}
            </a>
          ))}
        </nav>
        <div className="topo-dir">
          {store.modo === 'local' && <span className="modo">Modo local</span>}
          {sair && (
            <button className="link" onClick={sair}>
              Sair
            </button>
          )}
        </div>
      </header>
      <main>
        <h1>{tela.titulo}</h1>
        {store.modo === 'local' && tela.rota === 'painel' && (
          <p className="aviso">Modo local: os dados ficam só neste navegador até o Supabase ser ligado.</p>
        )}
        {erro ? (
          <div className="aviso">
            Não consegui carregar os dados: {erro}{' '}
            <button className="link" onClick={recarregar}>
              Tentar de novo
            </button>
          </div>
        ) : carregando ? (
          <p className="carregando">Carregando…</p>
        ) : (
          <tela.C />
        )}
      </main>
    </div>
  );
}

function Entrar({ cliente }: { cliente: SupabaseClient }) {
  const [email, setEmail] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState('');
  return (
    <div className="entrar">
      <div className="cartao">
        <h1>Central de Vendas</h1>
        {enviado ? (
          <p>Enviei um link de acesso para {email}. Abra o e-mail neste aparelho.</p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const { error } = await cliente.auth.signInWithOtp({
                email,
                options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true },
              });
              if (error) setErro(error.message);
              else setEnviado(true);
            }}
          >
            <label>
              Seu e-mail
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            <button className="primario">Receber link de acesso</button>
            {erro && <p className="aviso">{erro}</p>}
          </form>
        )}
      </div>
    </div>
  );
}

export function App() {
  const cliente = useMemo(() => criarCliente(), []);
  const [sessao, setSessao] = useState<Session | null | undefined>(cliente ? undefined : null);

  useEffect(() => {
    if (!cliente) return;
    cliente.auth.getSession().then(({ data }) => setSessao(data.session));
    const { data } = cliente.auth.onAuthStateChange((_e, s) => setSessao(s));
    return () => data.subscription.unsubscribe();
  }, [cliente]);

  const store = useMemo(() => (cliente ? new SupabaseStore(cliente) : new LocalStore()), [cliente]);

  if (cliente && sessao === undefined) return <p className="carregando">Carregando…</p>;
  if (cliente && !sessao) return <Entrar cliente={cliente} />;
  return (
    <ProvedorCentral store={store}>
      <Moldura sair={cliente ? () => cliente.auth.signOut() : undefined} />
    </ProvedorCentral>
  );
}
