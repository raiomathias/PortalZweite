import { useMemo, useState, type ReactNode } from 'react';
import { ChevronRight, Download } from 'lucide-react';
import { Buscador, Button, DataTable, TRAZO, usePaginado, type Columna } from '@/components/ui';
import { descargarCSV } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';

/**
 * Lista de la ficha: tabla con orden y búsqueda en escritorio; en celular, filas compactas (`movil`) con la misma
 * búsqueda, «cargar más» y CSV.
 */
export function TablaFicha<F extends Record<string, any>>({ columnas, filas, onFila, csv, vacio, movil }: {
  columnas: Columna<F>[]; filas: F[]; onFila?: (f: F) => void; csv: string; vacio: string; movil: (f: F) => { titulo: ReactNode; detalle: ReactNode; extra?: ReactNode };
}) {
  const esc = useEsEscritorio();
  const [q, setQ] = useState('');
  const val = (f: F, c: Columna<F>) => (c.valor ? c.valor(f) : c.render && typeof f[c.k] !== 'number' ? String(c.render(f) ?? '') : f[c.k]);
  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? filas.filter((f) => columnas.some((c) => String(val(f, c) ?? '').toLowerCase().includes(t))) : filas;
  }, [filas, columnas, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const { visibles, boton } = usePaginado(lista, 20, q);
  if (esc) return <DataTable columnas={columnas} filas={filas} limite={25} onFila={onFila} csv={csv} vacio={vacio} />;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <Buscador value={q} onChange={setQ} placeholder="Buscar" className="min-w-0 flex-1" />
        <Button variante="secundario" className="h-11" icono={<Download size={16} strokeWidth={TRAZO} />} onClick={() => descargarCSV(csv, [columnas.map((c) => c.t), ...lista.map((f) => columnas.map((c) => val(f, c)))])}>CSV</Button>
      </div>
      {!visibles.length ? <p className="py-5 text-center text-[13px] text-tinta2">{vacio}</p> : (
        <div className="overflow-hidden rounded-[14px] border border-linea">
          {visibles.map((f, i) => {
            const m = movil(f);
            const cuerpo = <><span className="flex min-w-0 flex-1 flex-col gap-0.5"><b className="text-[14px] font-semibold">{m.titulo}</b><span className="text-[12.5px] [overflow-wrap:anywhere] text-tinta2">{m.detalle}</span>{m.extra}</span>
              {onFila && <ChevronRight size={18} strokeWidth={TRAZO} className="shrink-0 text-tinta3" />}</>;
            return onFila
              ? <button key={i} type="button" onClick={() => onFila(f)} className="flex w-full items-center gap-2 border-b border-linea px-3 py-2.5 text-left last:border-b-0 hover:bg-surf2">{cuerpo}</button>
              : <div key={i} className="flex items-center gap-2 border-b border-linea px-3 py-2.5 last:border-b-0">{cuerpo}</div>;
          })}
        </div>
      )}
      <div className="flex flex-col items-stretch">{boton}</div>
    </div>
  );
}
