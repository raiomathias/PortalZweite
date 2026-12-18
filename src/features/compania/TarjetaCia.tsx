import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { useSesion } from '@/auth/sesion';
import { TRAZO } from '@/components/ui';
import escudoUrl from '@/illustrations/escudo.webp';
import { hoyISO } from '@/lib/fechas';
import { anioResumen } from '@/features/perfil/resumen/TarjetaAnual';
import { HistoriaCia } from './HistoriaCia';

/** Lo ven el Administrador de sistema, el rol base «Oficial» y quien tenga el permiso «tarjeta_cia» o el menú «Estadísticas». */
export function useVeResumenCia(): boolean {
  const { esAdminSistema, sesion, adminMenus, tienePermiso } = useSesion();
  return esAdminSistema || sesion?.permisos === 'Oficial' || adminMenus.includes('estadisticas') || tienePermiso('tarjeta_cia');
}

/** Tarjeta de Inicio (diciembre y enero) que abre «La Segunda en <año>». */
export function TarjetaCia() {
  const hoy = hoyISO();
  const anio = anioResumen(hoy);
  const [abierta, setAbierta] = useState(false);
  return (
    <section className="relative flex items-center gap-3.5 overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#5b0d0d_0%,#a51d1d_100%)] p-4 text-white shadow-[0_6px_18px_rgba(91,13,13,.25)]">
      <img src={escudoUrl} alt="" className="h-[52px] w-auto shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,.35)]" />
      <div className="min-w-0 flex-1">
        <div className="text-[11.5px] font-semibold tracking-[0.07em] text-oro-400 uppercase">Resumen de la compañía</div>
        <b className="titulo block text-[21px] leading-tight">La Segunda en {anio}</b>
        <span className="text-[12.5px] text-white/80">Llamados, carros y voluntarios del año, en video para redes sociales</span>
      </div>
      <button type="button" onClick={() => setAbierta(true)}
        className="inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-oro-400 px-3.5 font-semibold text-[#1a1400] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        <BarChart3 size={17} strokeWidth={TRAZO} /><span className="max-[380px]:sr-only">Ver el año</span>
      </button>
      <HistoriaCia abierto={abierta} onCerrar={() => setAbierta(false)} anio={anio} enCurso={hoy < `${anio}-12-31`} />
    </section>
  );
}
