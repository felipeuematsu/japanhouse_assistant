import type { ReactNode } from 'react';
import type { StatusLinha, StatusPedido } from '../core/motor';

const ROTULO: Record<string, string> = {
  coberto: 'Com nota',
  coberta: 'Com nota',
  manual: 'Marcada à mão',
  parcial: 'Parcial',
  sem_nota: 'Sem nota',
  pendente: 'Conferir',
  cancelado: 'Cancelado',
};

export function Chip({ status }: { status: StatusLinha | StatusPedido }) {
  return <span className={`chip chip-${status}`}>{ROTULO[status] ?? status}</span>;
}

export function Kpi({ rotulo, valor, detalhe, tom }: { rotulo: string; valor: ReactNode; detalhe?: ReactNode; tom?: 'bom' | 'alerta' | 'ruim' }) {
  return (
    <div className={`kpi ${tom ? 'kpi-' + tom : ''}`}>
      <div className="kpi-rotulo">{rotulo}</div>
      <div className="kpi-valor">{valor}</div>
      {detalhe && <div className="kpi-detalhe">{detalhe}</div>}
    </div>
  );
}

export function Tabela({ children }: { children: ReactNode }) {
  return (
    <div className="tabela-wrap">
      <table>{children}</table>
    </div>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <div className="vazio">{children}</div>;
}

export function Barra({ valor, total }: { valor: number; total: number }) {
  const pct = total ? Math.round((valor / total) * 100) : 0;
  return (
    <div className="barra" title={`${pct}%`}>
      <div className="barra-cheia" style={{ width: `${pct}%` }} />
    </div>
  );
}
