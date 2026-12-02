import { useMemo } from 'react';
import { BatteryWarning, CalendarClock, History, Siren, TriangleAlert, Wrench } from 'lucide-react';
import type { ItemInventario } from '@/api/types';
import { Titulo } from '@/components/layout/Pagina';
import { Badge, Barra, BotonExcel, Button, EmptyState, TRAZO, usePaginado } from '@/components/ui';
import { fFecha, hoyISO } from '@/lib/fechas';
import { cn } from '@/lib/formato';
import { diasHasta, estadoCarga, nivelDe, type EstadoCarga } from '@/lib/inventario';
import { BarraFiltros, detalleItem, Entrada, EstadoOperativo, filtrarItems, I, Miniatura, SinCoincidencias, useInv } from './comunes';

const dias = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
function textoHace(fecha?: string | null): string {
  const d = diasHasta(fecha);
  if (d === null) return '';
  if (d === 0) return 'hoy';
  return d < 0 ? `hace ${dias(Math.abs(d))}` : 'en el futuro';
}
const PRIORIDAD: Record<EstadoCarga, number> = { vencida: 0, 'por-vencer': 1, 'al-dia': 2 };

function TarjetaCarga({ item }: { item: ItemInventario }) {
  const { abrir } = useInv();
  const n = nivelDe(item);
  const estado = estadoCarga(item);
  const d = diasHasta(item.proxima_intervencion);
  const linea = 'flex items-start gap-1.5 text-[12.5px] text-tinta2';
  return (
    <article className={cn('flex h-full min-w-0 flex-col gap-2 rounded-[14px] border bg-surf p-3.5', estado === 'vencida' ? 'pz-pulso border-rojo-600' : estado === 'por-vencer' ? 'border-aviso' : 'border-linea')}>
      <header className="flex items-start gap-3">
        <Miniatura item={item} />
        <div className="min-w-0 flex-1">
          <b className="block [overflow-wrap:anywhere]">{item.nombre}</b>
          <span className="block text-[12.5px] text-tinta2 [overflow-wrap:anywhere]">{detalleItem(item)}</span>
        </div>
        {estado === 'vencida' ? <Badge tono="peligro">Vencida</Badge> : estado === 'por-vencer' ? <Badge tono="aviso">Por vencer</Badge> : null}
      </header>
      <EstadoOperativo estado={item.estado_operativo} />
      {n != null ? (
        <>
          <div className="flex items-center gap-2.5">
            <Barra pct={Math.max(n, 2)} alto={10} className="flex-1" color={n < 20 ? 'var(--color-rojo-600)' : n < 50 ? 'var(--pz-aviso)' : 'var(--pz-exito)'} />
            <b className="w-[46px] text-right tabular-nums">{n} %</b>
          </div>
          <p className={linea}>Último registro: <span className="tabular-nums">{fFecha(item.fecha_ultimo_nivel_carga)}</span>{textoHace(item.fecha_ultimo_nivel_carga) && ` (${textoHace(item.fecha_ultimo_nivel_carga)})`}</p>
        </>
      ) : <p className={cn(linea, 'italic')}>Sin registro de carga</p>}
      {item.historial_calibracion && <p className={linea}><Wrench size={15} strokeWidth={TRAZO} className="mt-px shrink-0" /><span><b className="text-tinta">Calibración:</b> {item.historial_calibracion}{item.fecha_ultima_calibracion ? ` (${fFecha(item.fecha_ultima_calibracion)})` : ''}</span></p>}
      {item.ultima_intervencion && <p className={linea}><Wrench size={15} strokeWidth={TRAZO} className="mt-px shrink-0" /><span><b className="text-tinta">Última intervención:</b> <span className="tabular-nums">{fFecha(item.ultima_intervencion)}</span></span></p>}
      {item.proxima_intervencion && <p className={linea}><CalendarClock size={15} strokeWidth={TRAZO} className="mt-px shrink-0" /><span><b className="text-tinta">Próxima intervención:</b> <span className="tabular-nums">{fFecha(item.proxima_intervencion)}</span></span></p>}
      {estado === 'vencida' && d !== null && <p role="status" className="flex items-center gap-2 rounded-[10px] bg-peligro-soft px-3 py-2 text-[13px] font-semibold text-peligro"><Siren size={17} strokeWidth={TRAZO} className="shrink-0" />Intervención vencida hace {dias(Math.abs(d))}</p>}
      {estado === 'por-vencer' && d !== null && <p role="status" className="flex items-center gap-2 rounded-[10px] bg-aviso-soft px-3 py-2 text-[13px] font-semibold text-aviso"><TriangleAlert size={17} strokeWidth={TRAZO} className="shrink-0" />Intervención {d === 0 ? 'hoy' : `en ${dias(d)}`}</p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <Button variante="secundario" tam="sm" className="h-11 flex-1 lg:h-9" icono={<History {...I} />} onClick={() => abrir(item.uid_inventario, 'historial')}>Ver historial</Button>
        <Button variante="fantasma" tam="sm" className="h-11 lg:h-9" onClick={() => abrir(item.uid_inventario)}>Ver ficha</Button>
      </div>
    </article>
  );
}

/** Niveles de carga: mismos filtros y mismo orden que la app anterior. */
export default function Cargas() {
  const { datos, filtros } = useInv();
  const f = filtros.cargas;
  const conCarga = useMemo(() => datos.inventario.filter((it) => it.requiere_carga === true), [datos.inventario]);
  const items = useMemo(() => {
    const l = filtrarItems(conCarga, f).filter((it) => {
      const n = nivelDe(it); const tiene = n !== null;
      if (f.nivel === '0' && !(tiene && n === 0)) return false;
      if (f.nivel === '20' && !(tiene && n < 20)) return false;
      if (f.nivel === '50' && !(tiene && n < 50)) return false;
      return true;
    });
    // Sin registro al final; luego vencidas, por vencer y menor nivel primero.
    return l.sort((a, b) => {
      const na = nivelDe(a), nb = nivelDe(b);
      return (Number(na == null) - Number(nb == null)) || (PRIORIDAD[estadoCarga(a)] - PRIORIDAD[estadoCarga(b)]) || ((na ?? 0) - (nb ?? 0)) || (a.nombre || '').localeCompare(b.nombre || '');
    });
  }, [conCarga, f]);
  const { visibles, boton } = usePaginado(items, 24, f);
  const nv = items.filter((i) => estadoCarga(i) === 'vencida').length;
  const np = items.filter((i) => estadoCarga(i) === 'por-vencer').length;

  return (
    <>
      <Titulo detalle="Equipos marcados como «Requiere carga». Se actualiza al registrar la bitácora.">Niveles de carga</Titulo>
      <BarraFiltros clave="cargas" porMaquina conNivel />
      {!conCarga.length ? <EmptyState tipo="inventario" titulo="Ningún equipo requiere carga" texto="Marca «Requiere carga periódica» al editar un material para que aparezca aquí." />
        : !items.length ? <SinCoincidencias clave="cargas" texto="No hay equipos con carga que coincidan con los filtros." />
          : (
            <>
              <div className="flex flex-wrap gap-2">
                <Badge tono="peligro"><BatteryWarning size={13} strokeWidth={2} />{nv} {nv === 1 ? 'intervención vencida' : 'intervenciones vencidas'}</Badge>
                <Badge tono="aviso">{np} por vencer</Badge>
                <Badge tono="exito">{items.length - nv - np} al día</Badge>
                <span className="flex-1" />
                <BotonExcel archivo={`niveles_de_carga_${hoyISO()}`} hoja="Niveles de carga"
                  columnas={['UID', 'Material', 'Máquina', 'Cortina', 'Nivel (%)', 'Fecha del nivel', 'Estado', 'Próxima intervención', 'Estado operativo']}
                  filas={() => items.map((it) => [it.uid_inventario, it.nombre, it.maquina, it.cortina, nivelDe(it), it.fecha_ultimo_nivel_carga, { vencida: 'Vencida', 'por-vencer': 'Por vencer', 'al-dia': 'Al día' }[estadoCarga(it)], it.proxima_intervencion, it.estado_operativo])} />
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {visibles.map((it, i) => <Entrada key={it.uid_inventario} i={i % 24}><TarjetaCarga item={it} /></Entrada>)}
              </div>
              <div className="flex flex-col items-stretch">{boton}</div>
            </>
          )}
    </>
  );
}
