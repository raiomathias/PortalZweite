import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSesion } from '@/auth/sesion';
import { Sheet } from '@/components/ui';
import type { ParteStats } from '@/lib/estadisticas';
import { motivoSinHoras } from '@/lib/estadisticasVistas';
import { fFecha } from '@/lib/fechas';
import { plural } from '@/lib/formato';
import { useVerParte } from './piezas';

/** Partes que no suman horas hombre, con el motivo y, si se puede, el acceso para corregirlos. */
export function SinDuracion({ abierto, onCerrar, partes }: { abierto: boolean; onCerrar: () => void; partes: ParteStats[] }) {
  const { puedeMenuAdmin } = useSesion();
  const [verParte, panel] = useVerParte();
  const lista = useMemo(() => partes.slice().sort((a, b) => b.f.localeCompare(a.f)), [partes]);
  return (
    <>
      <Sheet abierto={abierto} onCerrar={onCerrar} titulo={`${plural(partes.length, 'parte', 'partes')} sin duración`} descripcion="No suman horas hombre porque falta una hora o la duración no es válida.">
        <ul>
          {lista.map((p) => (
            <li key={p.id} className="flex items-center gap-3 border-b border-linea py-2 last:border-b-0">
              <button type="button" className="min-h-11 min-w-0 flex-1 text-left" onClick={() => { onCerrar(); verParte(p.id); }}>
                <span className="block font-semibold text-pri">{p.c || `#${p.id}`}</span>
                <span className="block text-[12.5px] text-tinta2">{fFecha(p.f)} · {p.acto} · {motivoSinHoras(p)}</span>
              </button>
              {puedeMenuAdmin('emergencias') && <Link to={`/admin/emergencias/${p.id}`} aria-label={`Corregir el parte ${p.c || p.id}`} className="grid min-h-11 place-items-center px-2 text-[13px] font-semibold text-pri no-underline hover:underline">Corregir</Link>}
            </li>
          ))}
        </ul>
      </Sheet>
      {panel}
    </>
  );
}
