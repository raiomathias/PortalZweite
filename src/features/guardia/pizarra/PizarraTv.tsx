import { useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '@/api';
import { Spinner } from '@/components/ui';
import { horaActual } from '@/lib/fechas';
import { alCambiarVersion, hayVersionNueva, recargarNueva } from '@/lib/version';
import { Tablero } from './Tablero';

const CADA_MS = 15_000, ENTRE_RECARGAS_MS = 15 * 60_000;
/** La pantalla queda encendida semanas sin que nadie la toque: toma sola la versión nueva, sin entrar en un ciclo si no lo logra. */
function recargarSola() {
  try {
    if (Date.now() - Number(localStorage.getItem('pz-tv-recarga') || 0) < ENTRE_RECARGAS_MS) return;
    localStorage.setItem('pz-tv-recarga', String(Date.now()));
  } catch { return; }
  void recargarNueva();
}

/** Televisor de la entrada: solo muestra. Se abre con su enlace propio, sin la cuenta de nadie. `?giro=90|270` si la imagen sale acostada. */
export default function PizarraTv() {
  const { codigo = '' } = useParams();
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['pizarra-tv', codigo], queryFn: () => api.pdPizarraTv(codigo), refetchInterval: api.ES_MOCK ? 1500 : CADA_MS, refetchIntervalInBackground: true, staleTime: 0 });
  useEffect(() => api.escucharPizarra(() => void qc.invalidateQueries({ queryKey: ['pizarra-tv'] })), [qc]);
  useEffect(() => { document.title = 'Pizarra de guardia'; if (hayVersionNueva()) recargarSola(); return alCambiarVersion(recargarSola); }, []);
  useEffect(() => {
    // Que la pantalla no se apague, en los equipos que lo permiten.
    let bloqueo: WakeLockSentinel | undefined, fuera = false;
    const pedir = () => { if (document.visibilityState === 'visible') void navigator.wakeLock?.request('screen').then((b) => { if (fuera) void b.release(); else bloqueo = b; }).catch(() => {}); };
    pedir(); document.addEventListener('visibilitychange', pedir);
    return () => { fuera = true; document.removeEventListener('visibilitychange', pedir); void bloqueo?.release(); };
  }, []);
  const giro = params.get('giro');
  return (
    <main className="pzb-tv">
      <div className="pzb-marco" data-giro={giro === '90' || giro === '270' ? giro : undefined}>
        {q.data ? <Tablero p={q.data} /> : (
          <div className="grid h-full place-items-center p-8 text-center text-[24px] text-[#111418]">{q.isError ? <p>{q.error.message}</p> : <Spinner />}</div>
        )}
        {q.data && q.isError && <p role="status" className="absolute inset-x-0 top-0 bg-[#b31919] py-1 text-center text-[18px] font-semibold text-white">Sin conexión. Última actualización: {horaActual(new Date(q.dataUpdatedAt))}</p>}
      </div>
    </main>
  );
}
