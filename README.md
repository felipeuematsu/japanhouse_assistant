# Central de Vendas · Japan House

App web para acompanhar as vendas da Japan House (TikTok, Shopee, Mercado Livre e Nuvemshop, via UpSeller) e saber **quais unidades vendidas já têm nota de entrada** (NF-e de compra ou cupom).

O app só **lê** dados. Ele não grava nada no UpSeller, nas lojas nem no Bling.

## O que faz

- **Painel**: unidades vendidas, quantas têm nota de entrada, quantas faltam, por loja.
- **Vendas**: cada pedido com seus itens (kits já abertos em componentes) e a nota que cobre cada unidade. Dá para marcar à mão "já tinha nota", um pedido ou vários de uma vez, sempre com motivo.
- **Produtos vendidos**: soma por SKU, cobertura e exportação em planilha das unidades sem nota (para pedir a nota de entrada) e da relação vendas × notas (para o contador).
- **Notas de entrada**: envio de XML de NF-e/NFC-e ou digitação de cupom. Só contam notas com destinatário LUXFORGE (CNPJ 61.163.233/0001-08); as outras ficam como referência.
- **Conferência**: itens de nota cujo código de barras não bate com nenhum SKU (liga uma vez e a Central lembra), e SKUs vendidos que não existem no armazém.
- **Importar**: arquivo do UpSeller, XMLs, notas digitadas e backup.

### Como a cobertura é calculada

1. Cada venda é aberta em SKUs do armazém (kits viram componentes).
2. Marcações manuais cobrem primeiro.
3. O restante consome os itens de nota do mesmo SKU, da nota mais antiga para a mais nova (FIFO).
4. Nota emitida depois da venda aparece com o aviso "nota posterior".

O cálculo roda no navegador a cada mudança; nada de alocação fica salvo.

## Rodar no computador

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm test         # testes do núcleo
npm run build    # gera dist/
```

Sem as variáveis do Supabase, o app roda em **modo local**: os dados ficam só no navegador (IndexedDB).

## Gerar o arquivo do UpSeller

1. No Brave, abra o UpSeller já logado.
2. Abra o console (F12 › Console), cole o conteúdo de `scripts/upseller-extract.js` e rode:

```js
const dados = await extrairUpSeller({ desde: '2026-11-13' });
baixarJson(dados);
```

3. Envie o `.json` baixado em **Importar**. Reenviar o mesmo período só atualiza.

O script não traz nome, CPF nem endereço do comprador.

## Ligar o Supabase (dados compartilhados e login)

1. Crie um projeto em <https://supabase.com>.
2. Em **SQL Editor**, rode `supabase/migrations/0001_central_vendas.sql`.
3. Ainda no SQL Editor, libere quem pode entrar:
   ```sql
   insert into public.membros (email) values ('seu-email@exemplo.com');
   ```
4. Em **Authentication › URL Configuration**, ponha o endereço do site em *Site URL* e em *Redirect URLs*.
5. Em **Project Settings › API**, copie a *Project URL* e a chave **anon / publishable**. Nunca use a chave `service_role` / secret no app.
6. Na Cloudflare, em **Workers & Pages › japanhouse-central › Settings › Variables and Secrets**, crie (tipo texto, ambiente Production):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

   Depois, em **Deployments**, use **Retry deployment** para o site pegar as variáveis. Para rodar no computador, use um arquivo `.env.local` com as mesmas variáveis.

A segurança fica no banco: cada tabela tem RLS e só e-mails da tabela `membros` leem ou gravam.

## Publicação (Cloudflare Pages)

O site é publicado pela Cloudflare Pages a cada push na `main` (o repositório pode ser privado).

1. Em <https://dash.cloudflare.com>, abra **Workers & Pages › Create › Pages › Connect to Git** e autorize só o repositório `japanhouse_assistant`.
2. Configuração do build:
   - Project name: `japanhouse-central`
   - Production branch: `main`
   - Framework preset: `Vite` (ou `None`)
   - Build command: `npm run build`
   - Build output directory: `dist`
3. **Save and Deploy**. O endereço fica `https://japanhouse-central.pages.dev`.
4. Domínio próprio (opcional): em **Custom domains**, adicione por exemplo `central.japanhouse.com.br` e crie na GoDaddy o CNAME `central` → `japanhouse-central.pages.dev`.

A versão do Node vem de `.node-version`, e `public/_headers` impede que buscadores indexem o site. O workflow `.github/workflows/ci.yml` só roda testes e build no GitHub.

## Dados

Este repositório guarda **só código**. Pedidos, notas e planilhas nunca entram no git (veja `.gitignore`).
