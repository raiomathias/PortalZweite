import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BatteryWarning, BedDouble, Check, ChevronRight, Flame, Package, ShieldCheck, Siren, Trophy } from 'lucide-react';
import * as api from '@/api';
import { useSesion } from '@/auth/sesion';
import { Pagina } from '@/components/layout/Pagina';
import { Badge, Skeleton, TRAZO } from '@/components/ui';
import { fFecha, fFechaDia, fFechaLarga, fHora, hoyISO, nombreMes, rangoMes } from '@/lib/fechas';
import { nombreCorto, plural } from '@/lib/formato';
import { useGuardiaPropuesta } from '@/features/guardia/usePropuesta';
import { borradoresGuardia } from '@/lib/borradorGuardia';
import { leerBorrador } from '@/features/emergencia/modelo';
import { cargasVencidas } from '@/lib/inventario';
import { resumenEnInicio, TarjetaAnual } from '@/features/perfil/resumen/TarjetaAnual';
import { TarjetaCia, useVeResumenCia } from '@/features/compania/TarjetaCia';

const I = { size: 20, strokeWidth: TRAZO };
function Acceso({ a, icono, titulo, children }: { a: string; icono: ReactNode; titulo: string; children: ReactNode }) {
  return (
    <Link to={a} className="flex min-h-[76px] min-w-0 items-center gap-3 rounded-[14px] border border-linea bg-surf p-3.5 text-inherit no-underline transition-transform duration-150 ease-out hover:border-azul-300 active:scale-[0.98]">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-pri-soft text-pri-ink">{icono}</span>
      <span className="min-w-0 flex-1"><b className="titulo block text-[17px] font-semibold">{titulo}</b>{children}</span>
      <ChevronRight {...I} className="shrink-0 text-tinta3" />
    </Link>
  );
}

const Pendiente = ({ a, titulo, detalle }: { a: string; titulo: string; detalle: string }) => (
  <Link to={a} className="flex min-h-[54px] items-center gap-3 border-t border-linea px-3.5 py-2 text-inherit no-underline hover:bg-surf2"><span className="min-w-0 flex-1 leading-tight"><b className="block">{titulo}</b><span className="block truncate text-[12.5px] text-tinta2">{detalle}</span></span><span className="shrink-0 text-[13.5px] font-semibold text-pri">Continuar</span></Link>
);

export default function Inicio() {
  const { sesion, datos, tieneAdmin } = useSesion();
  const hoy = hoyISO();
  const propuesta = useGuardiaPropuesta();
  const guardia = useQuery({ queryKey: ['guardia', propuesta?.fecha, propuesta?.tipo], queryFn: () => api.pdObtenerGuardia(propuesta!.fecha, propuesta!.tipo), enabled: !!propuesta });
  // Lo que quedó a medio llenar en este equipo, solo de esta persona.
  const usuario = sesion?.usuario ?? '';
  const [parte] = useState(() => leerBorrador(usuario)), [guardias] = useState(() => borradoresGuardia(usuario));
  const emergencias = useQuery({ queryKey: ['emergencias-dia', hoy], queryFn: () => api.pdEmergenciasDelDia(hoy) });
  const mes = rangoMes(hoy);
  const ranking = useQuery({ queryKey: ['ranking', mes.desde, mes.hasta], queryFn: () => api.pdRankingAsistencia(mes.desde, mes.hasta) });
  const vencidas = cargasVencidas(datos?.inventario ?? []).length;
  const yo = ranking.data?.yo;
  const veCia = useVeResumenCia();

  return (
    <Pagina titulo="Portal Zweite">
      <div><p className="text-tinta2">{fFechaLarga(hoy)}</p><h2 className="titulo text-[28px] leading-tight">Hola, {sesion?.nombre.split(' ')[0]}</h2></div>
      {resumenEnInicio(hoy) && <TarjetaAnual compacta />}
      {resumenEnInicio(hoy) && veCia && <TarjetaCia />}
      <Link to="/emergencia" className="flex items-center gap-3.5 rounded-2xl bg-rojo-600 p-4 text-white no-underline shadow-[0_6px_18px_rgba(200,30,30,.28)] transition-transform duration-150 ease-out active:scale-[0.98]">
        <span className="grid size-[52px] shrink-0 place-items-center rounded-[14px] bg-white/15"><Siren size={26} strokeWidth={TRAZO} /></span>
        <span className="flex-1"><b className="titulo block text-[21px] leading-tight">Registrar emergencia</b>Parte de emergencia por secciones</span>
        <ChevronRight {...I} />
      </Link>
      {(parte || guardias.length > 0) && (
        <section aria-label="Sin terminar" className="overflow-hidden rounded-[14px] border border-aviso/40 bg-surf">
          <p className="bg-aviso-soft px-3.5 py-2 text-[13px] font-semibold text-aviso">Sin terminar en este equipo</p>
          {parte && <Pendiente a="/emergencia" titulo={parte.sinConfirmar ? 'Parte por verificar' : 'Parte de emergencia'} detalle={[parte.form.fecha && fFecha(parte.form.fecha), parte.form.tipoActo.trim(), parte.form.direccion.trim()].filter(Boolean).join(' · ') || 'Recién empezado'} />}
          {guardias.map((g) => <Pendiente key={g.fecha + g.tipo} a={`/guardia?fecha=${g.fecha}&tipo=${g.tipo}`} titulo={`Guardia ${g.tipo.toLowerCase()}`} detalle={fFechaDia(g.fecha)} />)}
        </section>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <Acceso a="/guardia" icono={<BedDouble {...I} />} titulo={!propuesta || propuesta.fecha === hoy ? 'Guardia de hoy' : 'Guardia de anoche'}>
          {!propuesta || guardia.isPending ? <Skeleton className="mt-1 h-[18px] w-40" />
            : guardia.data ? <Badge tono="exito" className="h-auto! min-h-[22px] max-w-full py-0.5 whitespace-normal!"><Check size={13} strokeWidth={2.5} className="shrink-0" />{propuesta.tipo} · creada por {nombreCorto(guardia.data.creado_por)}</Badge>
            : <span className="text-[12.5px] text-tinta2">Aún no se registra la guardia {propuesta.tipo.toLowerCase()}</span>}
        </Acceso>
        <Acceso a="/inventario" icono={<Package {...I} />} titulo="Inventario">
          {vencidas > 0 ? <Badge tono="peligro"><BatteryWarning size={14} strokeWidth={TRAZO} />{plural(vencidas, 'carga vencida', 'cargas vencidas')}</Badge> : <span className="text-[12.5px] text-tinta2">Material menor por máquina</span>}
        </Acceso>
        <Acceso a="/perfil" icono={<Trophy {...I} />} titulo="Mi perfil">
          {ranking.isPending ? <Skeleton className="mt-1 h-[14px] w-48" />
            : <span className="text-[12.5px] text-tinta2">{yo ? `${yo.pos}.º en asistencia de ${nombreMes(+hoy.slice(5, 7))} · ${plural(yo.total, 'emergencia', 'emergencias')}` : 'Sin asistencias registradas este mes'}</span>}
        </Acceso>
        {tieneAdmin && <Acceso a="/admin" icono={<ShieldCheck {...I} />} titulo="Panel admin"><span className="text-[12.5px] text-tinta2">Por revisar, partes, guardias y personal</span></Acceso>}
      </div>
      <div className="eyebrow">Emergencias de hoy</div>
      {emergencias.isPending ? <Skeleton className="h-[70px] rounded-[14px]" />
        : emergencias.data?.length ? (
          <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {emergencias.data.map((e) => (
              <div key={e.parte_id} className="flex items-center gap-3 border-b border-linea px-3.5 py-3 last:border-b-0">
                <span className="grid size-[46px] shrink-0 place-items-center rounded-[10px] bg-pri-soft text-pri-ink"><Flame {...I} /></span>
                <div className="min-w-0 flex-1"><b>{e.codigo}</b> · {e.tipo_acto}<div className="text-[12.5px] text-tinta2 tabular-nums">Inicio {fHora(e.hora_inicio)}</div></div>
              </div>
            ))}
          </div>
        ) : <p className="rounded-[14px] border border-linea bg-surf px-3.5 py-4 text-tinta2">{emergencias.isError ? 'No se pudieron cargar las emergencias de hoy.' : 'No hay emergencias registradas hoy.'}</p>}
    </Pagina>
  );
}
