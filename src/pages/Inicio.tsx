import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BatteryWarning, BedDouble, Check, ChevronRight, Flame, Package, ShieldCheck, Siren, Trophy, Truck } from 'lucide-react';
import * as api from '@/api';
import { useSesion } from '@/auth/sesion';
import { Pagina } from '@/components/layout/Pagina';
import { Badge, Skeleton, TRAZO } from '@/components/ui';
import { fFechaLarga, fHora, horaActual, hoyISO, nombreMes, rangoMes } from '@/lib/fechas';
import { nombreCorto, plural } from '@/lib/formato';
import { cargasVencidas } from '@/lib/inventario';
import { textoEstadoCarro } from '@/lib/carros';

const I = { size: 20, strokeWidth: TRAZO };
function Acceso({ a, icono, titulo, children }: { a: string; icono: ReactNode; titulo: string; children: ReactNode }) {
  return (
    <Link to={a} className="flex min-h-[76px] items-center gap-3 rounded-[14px] border border-linea bg-surf p-3.5 text-inherit no-underline transition-transform duration-150 ease-out hover:border-azul-300 active:scale-[0.98]">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-pri-soft text-pri-ink">{icono}</span>
      <span className="min-w-0 flex-1"><b className="titulo block text-[17px] font-semibold">{titulo}</b>{children}</span>
      <ChevronRight {...I} className="shrink-0 text-tinta3" />
    </Link>
  );
}

export default function Inicio() {
  const { sesion, datos, tieneAdmin } = useSesion();
  const hoy = hoyISO();
  const tipo = (() => { const h = horaActual(); return h >= '08:00' && h < '20:00' ? 'Diurna' : 'Nocturna'; })();
  const guardia = useQuery({ queryKey: ['guardia', hoy, tipo], queryFn: () => api.pdObtenerGuardia(hoy, tipo) });
  const emergencias = useQuery({ queryKey: ['emergencias-dia', hoy], queryFn: () => api.pdEmergenciasDelDia(hoy) });
  const mes = rangoMes(hoy);
  const ranking = useQuery({ queryKey: ['ranking', mes.desde, mes.hasta], queryFn: () => api.pdRankingAsistencia(mes.desde, mes.hasta) });
  const vencidas = cargasVencidas(datos?.inventario ?? []).length;
  const yo = ranking.data?.yo;
  const carros = datos?.carros ?? [];
  const fueraDeServicio = carros.filter((c) => c.estado !== 'en_servicio');

  return (
    <Pagina titulo="Portal Zweite">
      <div><p className="text-tinta2">{fFechaLarga(hoy)}</p><h2 className="titulo text-[28px] leading-tight">Hola, {sesion?.nombre.split(' ')[0]}</h2></div>
      <Link to="/emergencia" className="flex items-center gap-3.5 rounded-2xl bg-rojo-600 p-4 text-white no-underline shadow-[0_6px_18px_rgba(200,30,30,.28)] transition-transform duration-150 ease-out active:scale-[0.98]">
        <span className="grid size-[52px] shrink-0 place-items-center rounded-[14px] bg-white/15"><Siren size={26} strokeWidth={TRAZO} /></span>
        <span className="flex-1"><b className="titulo block text-[21px] leading-tight">Registrar emergencia</b>Parte de emergencia por secciones</span>
        <ChevronRight {...I} />
      </Link>
      <div className="grid gap-3 md:grid-cols-2">
        <Acceso a="/guardia" icono={<BedDouble {...I} />} titulo="Guardia de hoy">
          {guardia.isPending ? <Skeleton className="mt-1 h-[18px] w-40" />
            : guardia.data ? <Badge tono="exito"><Check size={13} strokeWidth={2.5} />{tipo} · creada por {nombreCorto(guardia.data.creado_por)}</Badge>
            : <span className="text-[12.5px] text-tinta2">Aún no se registra la guardia {tipo.toLowerCase()}</span>}
        </Acceso>
        {carros.length > 0 && (
          <Acceso a="/inventario/carros" icono={<Truck {...I} />} titulo="Material mayor">
            {fueraDeServicio.length
              ? <span className="flex flex-wrap gap-1">{fueraDeServicio.map((c) => <Badge key={c.nombre} tono={c.estado === 'en_reparacion' ? 'aviso' : 'peligro'}>{c.nombre}: {textoEstadoCarro(c.estado).toLowerCase()}</Badge>)}</span>
              : <Badge tono="exito"><Check size={13} strokeWidth={2.5} />{carros.length === 1 ? 'El carro está en servicio' : `Los ${carros.length} carros en servicio`}</Badge>}
          </Acceso>
        )}
        <Acceso a="/inventario/mapa" icono={<Package {...I} />} titulo="Material menor">
          {vencidas > 0 ? <Badge tono="peligro"><BatteryWarning size={14} strokeWidth={TRAZO} />{plural(vencidas, 'carga vencida', 'cargas vencidas')}</Badge> : <span className="text-[12.5px] text-tinta2">Material menor por máquina</span>}
        </Acceso>
        <Acceso a="/perfil" icono={<Trophy {...I} />} titulo="Mi perfil">
          {ranking.isPending ? <Skeleton className="mt-1 h-[14px] w-48" />
            : <span className="text-[12.5px] text-tinta2">{yo ? `${yo.pos}.º en asistencia de ${nombreMes(+hoy.slice(5, 7))} · ${plural(yo.total, 'emergencia', 'emergencias')}` : 'Sin asistencias registradas este mes'}</span>}
        </Acceso>
        {tieneAdmin && <Acceso a="/admin" icono={<ShieldCheck {...I} />} titulo="Panel admin"><span className="text-[12.5px] text-tinta2">Partes, guardias y estadísticas</span></Acceso>}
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
