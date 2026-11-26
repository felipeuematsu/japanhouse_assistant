import { useState } from 'react';
import type { ArquivoLido } from '../core/carga';
import { useCentral } from '../estado';
import { Tabela } from '../ui/comum';
import { dataHoraISO } from '../util';

export async function lerArquivos(lista: FileList | null): Promise<ArquivoLido[]> {
  if (!lista) return [];
  return Promise.all(
    [...lista].map(async (f) => {
      const buf = await f.arrayBuffer();
      let texto = new TextDecoder('utf-8').decode(buf);
      // XML antigo em ISO-8859-1
      if (/encoding=["']ISO-8859-1["']/i.test(texto.slice(0, 200))) texto = new TextDecoder('iso-8859-1').decode(buf);
      return { nome: f.name, texto };
    }),
  );
}

export function Importar() {
  const { importar, dados, store } = useCentral();
  const [msgs, setMsgs] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(files: FileList | null) {
    setOcupado(true);
    try {
      setMsgs(await importar(await lerArquivos(files)));
    } catch (e) {
      setMsgs([(e as Error).message]);
    } finally {
      setOcupado(false);
    }
  }

  const historico = [...dados.importacoes].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).slice(0, 30);

  return (
    <div className="pilha">
      <section className="cartao">
        <h2>Enviar arquivos</h2>
        <p>Aceita, um ou vários de uma vez:</p>
        <ul>
          <li>
            <strong>Pedidos e produtos do UpSeller</strong> (.json gerado pelo script <code>scripts/upseller-extract.js</code>). Reenviar o mesmo período só atualiza.
          </li>
          <li>
            <strong>XML de NF-e ou NFC-e</strong> de compra. Notas com outro destinatário ficam guardadas só como referência.
          </li>
          <li>
            <strong>Notas digitadas</strong> (.json da Central) e <strong>backup</strong> completo.
          </li>
        </ul>
        <label className={`botao primario ${ocupado ? 'desligado' : ''}`}>
          {ocupado ? 'Importando…' : 'Escolher arquivos'}
          <input type="file" multiple accept=".json,.xml" hidden disabled={ocupado} onChange={(e) => enviar(e.target.files).then(() => (e.target.value = ''))} />
        </label>
        {msgs.length > 0 && (
          <ul className="aviso">
            {msgs.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="cartao">
        <h2>Como gerar o arquivo do UpSeller</h2>
        <ol>
          <li>No Brave, abra o UpSeller já logado.</li>
          <li>Abra o console (F12 › Console), cole o conteúdo de <code>scripts/upseller-extract.js</code> e depois rode:</li>
        </ol>
        <pre>{`const dados = await extrairUpSeller({ desde: '2026-11-13' });
baixarJson(dados);`}</pre>
        <p className="nota-rodape">O script só lê pedidos e produtos. Ele não traz nome, CPF nem endereço do comprador. O Claude também pode rodar isso por você.</p>
      </section>

      <section>
        <h2>Histórico</h2>
        {historico.length ? (
          <Tabela>
            <thead>
              <tr>
                <th>Quando</th>
                <th>Arquivo</th>
                <th>Resumo</th>
              </tr>
            </thead>
            <tbody>
              {historico.map((i) => (
                <tr key={i.id}>
                  <td className="nowrap">{dataHoraISO(i.criadoEm)}</td>
                  <td>{i.arquivo}</td>
                  <td>
                    {Object.entries(i.resumo)
                      .filter(([k]) => k !== 'extraidoEm')
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(' · ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        ) : (
          <p className="nota-rodape">Nenhuma importação ainda.</p>
        )}
      </section>

      <section className="cartao">
        <h2>Cópia de segurança</h2>
        <p>
          {store.modo === 'local'
            ? 'Modo local: os dados ficam só neste navegador. Baixe uma cópia antes de limpar o navegador ou trocar de computador.'
            : 'Os dados ficam no Supabase. A cópia serve para guardar um retrato do dia.'}
        </p>
        <button onClick={() => import('../exportar').then((m) => m.exportarBackup(dados))}>Baixar cópia (.json)</button>
      </section>
    </div>
  );
}
