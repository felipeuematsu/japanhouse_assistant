export const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const num = (v: number) => v.toLocaleString('pt-BR');

/** 'AAAA-MM-DD HH:mm:ss' ou 'AAAA-MM-DD' → 'dd/mm/aaaa HH:mm' */
export function dataHora(s: string | null | undefined): string {
  if (!s) return '';
  const [d, h] = s.split(/[ T]/);
  const [a, m, dia] = d.split('-');
  return `${dia}/${m}/${a}${h ? ' ' + h.slice(0, 5) : ''}`;
}
export const data = (s: string | null | undefined) => dataHora(s).slice(0, 10);

export const NOME_PLATAFORMA: Record<string, string> = {
  tiktok: 'TikTok',
  shopee: 'Shopee',
  mercado: 'Mercado Livre',
  nuvemshop: 'Nuvemshop',
};
export const plataforma = (p: string) => NOME_PLATAFORMA[p] ?? p;

export function cnpj(c: string): string {
  const d = c.replace(/\D/g, '');
  return d.length === 14 ? d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5') : c;
}

export const hojeBRT = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
export const agoraISO = () => new Date().toISOString();
export const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

/** ISO em UTC → 'dd/mm/aaaa HH:mm' no horário de Brasília */
export function dataHoraISO(iso: string | null | undefined): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso;
  return dataHora(new Date(t - 3 * 3600e3).toISOString().replace('T', ' ').slice(0, 19));
}
