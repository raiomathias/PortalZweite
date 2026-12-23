import { useId, useMemo, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Buscador, FechaInput, Field, Marca, Select, Switch, TRAZO } from '@/components/ui';
import { fFecha } from '@/lib/fechas';
import { cn } from '@/lib/formato';
import { lblActo, opcionesPersona, type DatosStats } from '@/lib/estadisticas';
import { FILTROS_INFORME, OPS_FILTRO, opcionesActo, PERIODOS, type FiltrosInforme, type Periodo } from '@/lib/informe/definicion';
import type { FiltroPropio, Opcion, ValorOp } from '@/lib/informe/tipos';
import { useEstadisticas } from '../contexto';

export function FilaSwitch({ texto, ayuda, activo, onCambio }: { texto: string; ayuda?: string; activo: boolean; onCambio: (v: boolean) => void }) {
  return (
    <div className="flex min-h-11 items-center gap-3">
      <div className="min-w-0 flex-1"><span className="block text-[13.5px] font-medium">{texto}</span>{ayuda && <span className="block text-[12px] text-tinta2">{ayuda}</span>}</div>
      <Switch activo={activo} onCambio={onCambio} etiqueta={texto} />
    </div>
  );
}

/** Período por atajo (se vuelve a calcular), por año o entre dos fechas fijas. Con `heredar`, puede quedar igual al del informe. */
export function CampoPeriodo({ valor, onCambio, heredar, etiqueta = 'Período', ayuda }: { valor: Periodo | null; onCambio: (p: Periodo | null) => void; heredar?: boolean; etiqueta?: string; ayuda?: string }) {
  const { datos } = useEstadisticas(), id = useId();
  const anios = datos.anios.slice().reverse(), k = valor?.k ?? '';
  return (
    <div className="flex flex-col gap-2.5">
      <Field etiqueta={etiqueta} htmlFor={id} ayuda={ayuda}>
        <Select id={id} value={k} onChange={(e) => onCambio(e.target.value ? (e.target.value === 'fijo' ? { k: 'fijo', desde: '', hasta: '' } : { k: e.target.value }) : null)}>
          {heredar && <option value="">El del informe</option>}
          <optgroup label="Se recalcula cada vez">{PERIODOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</optgroup>
          <optgroup label="Fijo">{(k[0] === 'y' && !anios.includes(k.slice(1)) ? [k.slice(1), ...anios] : anios).map((a) => <option key={a} value={'y' + a}>Año {a}</option>)}<option value="fijo">Entre dos fechas</option></optgroup>
        </Select>
      </Field>
      {valor?.k === 'fijo' && (
        <div className="grid grid-cols-2 gap-2.5">
          <Field etiqueta="Desde" htmlFor={id + 'd'}><FechaInput id={id + 'd'} value={valor.desde ?? ''} onChange={(v) => { if (v !== (valor.desde ?? '')) onCambio({ ...valor, desde: v }); }} /></Field>
          <Field etiqueta="Hasta" htmlFor={id + 'h'}><FechaInput id={id + 'h'} value={valor.hasta ?? ''} onChange={(v) => { if (v !== (valor.hasta ?? '')) onCambio({ ...valor, hasta: v }); }} /></Field>
          {valor.desde && valor.hasta && valor.hasta < valor.desde && <p role="alert" className="col-span-2 text-[12.5px] font-medium text-peligro">La fecha «Hasta» es anterior a «Desde».</p>}
        </div>
      )}
    </div>
  );
}

const NOMBRE_FILTRO: Record<FiltroPropio | 'pruebas' | 'origen', string> = { acto: 'Tipo de acto', maq: 'Máquina', asis: 'Asistencia a partes', gt: 'Guardia', gran: 'Agrupar gráficos por', rentado: 'Conductor rentado', pruebas: 'Partes', origen: 'Origen de datos' };
type ClaveFiltro = keyof typeof NOMBRE_FILTRO;
/** Un filtro del informe o de una sola estadística. `valor` nulo: como el informe. */
export function CampoFiltro({ k, valor, heredar, onCambio }: { k: ClaveFiltro; valor: string | null; heredar?: boolean; onCambio: (v: string | null) => void }) {
  const { datos } = useEstadisticas(), id = useId();
  const actos = useMemo(() => (k === 'acto' ? opcionesActo(datos) : null), [k, datos]);
  const fuera = actos && valor && ![...actos.actos, ...actos.familias].some((o) => o[0] === valor);
  return (
    <Field etiqueta={NOMBRE_FILTRO[k]} htmlFor={id}>
      <Select id={id} value={valor ?? '-'} onChange={(e) => onCambio(e.target.value === '-' ? null : e.target.value)}>
        {heredar && <option value="-">Como el informe</option>}
        {actos ? (
          <>
            <option value="">Todos</option>
            {fuera && <option value={valor!}>{lblActo(valor!.slice(2))} (sin partes)</option>}
            <optgroup label="Familias">{actos.familias.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</optgroup>
            <optgroup label="Actos">{actos.actos.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</optgroup>
          </>
        ) : OPS_FILTRO[k as keyof typeof OPS_FILTRO].map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </Select>
    </Field>
  );
}
export const CLAVES_FILTRO: ClaveFiltro[] = ['acto', 'maq', 'asis', 'gt', 'pruebas', 'origen', 'rentado', 'gran'];
export const leerFiltro = (f: FiltrosInforme, k: ClaveFiltro): string => (k === 'rentado' ? (f.rentado ? 'si' : 'no') : f[k]);
export const ponerFiltro = (f: FiltrosInforme, k: ClaveFiltro, v: string | null): FiltrosInforme => ({ ...f, [k]: k === 'rentado' ? v === 'si' : v ?? FILTROS_INFORME[k] }) as FiltrosInforme;

/** Elegir varias personas o varios partes: lo elegido arriba, con un buscador para agregar. */
function ListaBuscable({ etiqueta, ayuda, items, valor, onCambio, buscar }: { etiqueta: string; ayuda?: string; items: Array<[string, string]>; valor: string[]; onCambio: (v: string[]) => void; buscar: string }) {
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase(), vis = items.filter(([, x]) => !t || x.toLowerCase().includes(t)).slice(0, 60), nombre = new Map(items);
  const alternar = (k: string) => onCambio(valor.includes(k) ? valor.filter((x) => x !== k) : [...valor, k]);
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1 text-[13px] font-semibold text-tinta2">{etiqueta}{valor.length > 0 && ` (${valor.length})`}</legend>
      {ayuda && <p className="-mt-1 text-[12px] text-tinta2">{ayuda}</p>}
      {valor.length > 0 && (
        <ul aria-label={`${etiqueta}: elegidos`} className="flex flex-wrap gap-1.5">
          {valor.map((k) => <li key={k} className="min-w-0"><button type="button" onClick={() => alternar(k)} aria-label={`Quitar ${nombre.get(k) ?? k}`} className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-[8px] bg-pri-soft px-2.5 text-[13px] font-medium text-pri-ink hover:brightness-95 max-lg:min-h-11"><span className="truncate">{nombre.get(k) ?? k}</span><X size={14} strokeWidth={TRAZO} aria-hidden className="shrink-0" /></button></li>)}
        </ul>
      )}
      <Buscador value={q} onChange={setQ} placeholder={buscar} />
      <div className="max-h-[232px] overflow-y-auto rounded-[10px] border border-linea">
        {vis.map(([k, x]) => (
          <button key={k} type="button" role="checkbox" aria-checked={valor.includes(k)} onClick={() => alternar(k)} className="flex min-h-11 w-full items-center gap-2.5 border-b border-linea/70 px-2.5 py-1 text-left text-[13.5px] last:border-b-0 hover:bg-surf2">
            <Marca activa={valor.includes(k)} className="size-5 rounded-md" /><span className="min-w-0 flex-1">{x}</span>
          </button>
        ))}
        {!vis.length && <p className="px-3 py-3 text-[13px] text-tinta2">Nada coincide con la búsqueda.</p>}
      </div>
      {items.length > vis.length && !t && <p className="text-[12px] text-tinta2">Escribe para buscar entre {items.length}.</p>}
    </fieldset>
  );
}
const partesElegibles = (d: DatosStats): Array<[string, string]> => d.partes.slice().sort((a, b) => (b.f + (b.hi || '')).localeCompare(a.f + (a.hi || ''))).map((p) => [String(p.id), [p.c || `#${p.id}`, fFecha(p.f), lblActo(p.acto), p.d].filter(Boolean).join(' · ')]);

/** Control de una opción de la estadística. */
export function CampoOpcion({ o, valor, onCambio }: { o: Opcion; valor: ValorOp | undefined; onCambio: (v: ValorOp) => void }) {
  const { datos } = useEstadisticas(), id = useId();
  const items = useMemo(() => (o.tipo === 'personas' ? opcionesPersona(datos) : o.tipo === 'partes' ? partesElegibles(datos) : []), [o.tipo, datos]);
  const l = Array.isArray(valor) ? valor : [];
  if (o.tipo === 'lista') return <Field etiqueta={o.t} htmlFor={id} ayuda={o.ayuda}><Select id={id} value={String(valor ?? o.ini)} onChange={(e) => onCambio(e.target.value)}>{o.ops.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select></Field>;
  if (o.tipo === 'si') return <FilaSwitch texto={o.t} ayuda={o.ayuda} activo={!!valor} onCambio={onCambio} />;
  if (o.tipo !== 'varios') return <ListaBuscable etiqueta={o.t} ayuda={o.ayuda} items={items} valor={l} onCambio={onCambio} buscar={o.tipo === 'personas' ? 'Buscar por nombre o clave' : 'Buscar por código, fecha o dirección'} />;
  return (
    <fieldset>
      <legend className="mb-1 text-[13px] font-semibold text-tinta2">{o.t}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-3">
        {o.ops.map(([v, t]) => {
          const on = l.includes(v), unica = on && l.length === 1;
          return (
            <button key={v} type="button" role="checkbox" aria-checked={on} disabled={unica} title={unica ? 'Debe quedar al menos una' : undefined} onClick={() => onCambio(o.ops.map((x) => x[0]).filter((x) => (x === v ? !on : l.includes(x))))}
              className={cn('flex min-h-11 items-center gap-2 rounded-[8px] text-left text-[13px] leading-tight hover:text-pri lg:min-h-9')}><Marca activa={on} className="size-5 rounded-md" />{t}</button>
          );
        })}
      </div>
    </fieldset>
  );
}
/** Sección plegada, para lo que se cambia pocas veces. */
export function Plegable({ titulo, detalle, children }: { titulo: string; detalle?: string; children: ReactNode }) {
  return (
    <details className="group border-t border-linea/70">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-[13.5px] font-semibold text-pri [&::-webkit-details-marker]:hidden">
        <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 transition-transform group-open:rotate-90"><path d="m9 18 6-6-6-6" /></svg>
        <span className="shrink-0">{titulo}</span>{detalle && <span className="min-w-0 flex-1 truncate text-right text-[12.5px] font-normal text-tinta2 group-open:hidden">{detalle}</span>}
      </summary>
      <div className="flex flex-col gap-3 pt-1 pb-4">{children}</div>
    </details>
  );
}
