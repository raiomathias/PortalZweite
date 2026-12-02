import { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useDirectorio } from '@/auth/sesion';
import { Select, TRAZO } from '@/components/ui';
import escudoUrl from '@/illustrations/escudo.webp';
import { hoyISO } from '@/lib/fechas';
import { HistoriaAnual } from './Historia';

/** Año que se resume: en enero, el que acaba de terminar; el resto del año, el que está en curso. */
export function anioResumen(hoy: string): number {
  const anio = Number(hoy.slice(0, 4));
  return hoy.slice(5, 7) === '01' ? anio - 1 : anio;
}
/** En Inicio la tarjeta se muestra solo en diciembre y enero. */
export const resumenEnInicio = (hoy: string) => ['12', '01'].includes(hoy.slice(5, 7));

/**
 * Acceso a «Tu año en la Segunda». En Mi perfil va completa (y el Administrador de sistema puede abrir el de
 * cualquiera); en Inicio, `compacta`: una sola fila con el botón.
 */
export function TarjetaAnual({ esAdmin = false, compacta = false }: { esAdmin?: boolean; compacta?: boolean }) {
  const hoy = hoyISO();
  const anio = anioResumen(hoy);
  const [abierta, setAbierta] = useState<{ clave: string | null } | null>(null);
  const [otra, setOtra] = useState('');
  const { dir } = useDirectorio();
  const personas = useMemo(() => [...dir.todos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [dir.todos]);

  const historia = <HistoriaAnual abierto={!!abierta} onCerrar={() => setAbierta(null)} anio={anio} enCurso={hoy < `${anio}-12-31`} clave={abierta?.clave ?? null} />;
  if (compacta) {
    return (
      <section className="relative flex items-center gap-3.5 overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#0b2a52_0%,#14508f_100%)] p-4 text-white shadow-[0_6px_18px_rgba(7,26,51,.25)]">
        <img src={escudoUrl} alt="" className="h-[52px] w-auto shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,.35)]" />
        <div className="min-w-0 flex-1">
          <div className="text-[11.5px] font-semibold tracking-[0.07em] text-oro-400 uppercase">Resumen anual</div>
          <b className="titulo block text-[21px] leading-tight">Tu {anio} en la Segunda</b>
          <span className="text-[12.5px] text-white/80">Mira tu año y compártelo en Instagram o WhatsApp</span>
        </div>
        <button type="button" onClick={() => setAbierta({ clave: null })}
          className="inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-oro-400 px-3.5 font-semibold text-[#1a1400] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          <Sparkles size={17} strokeWidth={TRAZO} /><span className="max-[380px]:sr-only">Ver mi año</span>
        </button>
        {historia}
      </section>
    );
  }
  return (
    <section className="relative overflow-hidden rounded-[18px] bg-[linear-gradient(135deg,#0b2a52_0%,#14508f_100%)] p-4 text-white shadow-[0_10px_30px_rgba(7,26,51,.25)]">
      <img src={escudoUrl} alt="" className="pointer-events-none absolute -top-5 -right-7 h-[130px] w-auto rotate-[10deg] opacity-15" />
      <div className="relative flex flex-col gap-3">
        <div>
          <div className="text-[12px] font-semibold tracking-[0.07em] text-oro-400 uppercase">Resumen anual</div>
          <h3 className="titulo text-[24px] leading-tight">Tu {anio} en la Segunda</h3>
          <p className="mt-1 max-w-[44ch] text-[13.5px] text-white/80">
            Tus emergencias, horas en terreno, noches de guardia, tu dupla del año e insignias. Cada lámina se puede compartir en Instagram o WhatsApp.
          </p>
        </div>
        <button type="button" onClick={() => setAbierta({ clave: null })}
          className="inline-flex h-[46px] items-center justify-center gap-2 self-start rounded-xl bg-oro-400 px-[18px] font-semibold text-[#1a1400] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          <Sparkles size={18} strokeWidth={TRAZO} />Ver mi año
        </button>
        {esAdmin && (
          <div className="flex flex-wrap items-center gap-2 border-t border-white/15 pt-3">
            <label htmlFor="ra-persona" className="w-full text-[12.5px] text-white/75">Como administrador, puedes ver el de cualquier voluntario:</label>
            <Select id="ra-persona" className="min-w-0 flex-1" value={otra} onChange={(e) => setOtra(e.target.value)}>
              <option value="">Elige a una persona…</option>
              {personas.map((p) => <option key={p.clave} value={p.clave}>{p.nombre} · {p.clave}</option>)}
            </Select>
            <button type="button" disabled={!otra} onClick={() => setAbierta({ clave: otra })}
              className="h-[46px] rounded-xl bg-white px-5 font-semibold text-azul-900 hover:bg-azul-50 disabled:opacity-60">Ver</button>
          </div>
        )}
      </div>
      {historia}
    </section>
  );
}
