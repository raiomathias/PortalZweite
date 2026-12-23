import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DropdownMenu } from 'radix-ui';
import { CalendarDays, Check, ChevronDown, Download, FileSliders, FileStack, FileText, Printer, SlidersHorizontal, X } from 'lucide-react';
import { Button, EmptyState, FechaInput, Field, Select, Sheet, TRAZO } from '@/components/ui';
import { fFecha } from '@/lib/fechas';
import { cn, plural } from '@/lib/formato';
import { aplicarRapido, FILTROS_INICIALES, lblActo, MAQS, type Filtros } from '@/lib/estadisticas';
import { atajosPeriodo, rangoVisible } from '@/lib/estadisticasVistas';
import { useEstadisticas } from './contexto';
import { BASE_ESTADISTICAS } from './Navegacion';

const PARTES: Array<[Filtros['pruebas'], string]> = [['reales', 'Solo reales'], ['pruebas', 'Solo de prueba'], ['todas', 'Todos']];
const ORIGEN: Array<[Filtros['origen'], string]> = [['todos', 'Todos'], ['excel', 'Histórico (Excel)'], ['app', 'Registrados en la app']];
const GUARDIA: Array<[string, string]> = [['', 'Diurna y nocturna'], ['Diurna', 'Solo diurna'], ['Nocturna', 'Solo nocturna']];
const ASIS: Array<[Filtros['asis'], string]> = [['todas', 'Llamado y cuartel'], ['llamado', 'Solo al llamado'], ['cuartel', 'Solo cubriendo cuartel']];
const RENTADO: Array<[string, string]> = [['no', 'Ocultar'], ['si', 'Mostrar']];
const AGRUPAR: Array<[Filtros['gran'], string]> = [['auto', 'Automático'], ['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']];
const de = <T extends string>(ops: Array<[T, string]>, v: string) => ops.find((o) => o[0] === v)?.[1] ?? v;
type Clave = Exclude<keyof Filtros, 'rapido' | 'desde' | 'hasta'>;

/** Filtros distintos del período que están en uso, con su texto. */
function enUso(f: Filtros): Array<[Clave, string]> {
  const r: Array<[Clave, string]> = [];
  if (f.pruebas !== 'reales') r.push(['pruebas', f.pruebas === 'todas' ? 'Partes reales y de prueba' : 'Solo partes de prueba']);
  if (f.origen !== 'todos') r.push(['origen', de(ORIGEN, f.origen)]);
  if (f.acto) r.push(['acto', 'Acto ' + f.acto]);
  if (f.maq) r.push(['maq', 'Máquina ' + f.maq]);
  if (f.gt) r.push(['gt', 'Guardia ' + f.gt.toLowerCase()]);
  if (f.asis !== 'todas') r.push(['asis', 'Asistencia: ' + de(ASIS, f.asis).toLowerCase()]);
  if (f.rentado) r.push(['rentado', 'Con conductor rentado']);
  if (f.gran !== 'auto') r.push(['gran', 'Por ' + de(AGRUPAR, f.gran).toLowerCase()]);
  return r;
}

/** Los demás filtros en su valor inicial, sin tocar el período. */
const soloPeriodo = (f: Filtros): Filtros => ({ ...FILTROS_INICIALES, rapido: f.rapido, desde: f.desde, hasta: f.hasta });

function FormularioFiltros() {
  const { f, setF, datos } = useEstadisticas();
  const id = useId();
  const sel = <T extends string>(k: Exclude<Clave, 'rentado'>, etiqueta: string, ops: Array<[T, string]>, ayuda?: string) => (
    <Field etiqueta={etiqueta} htmlFor={id + k} ayuda={ayuda}>
      <Select id={id + k} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}>{ops.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select>
    </Field>
  );
  return (
    <div className="grid gap-3.5 sm:grid-cols-2">
      {sel('acto', 'Tipo de acto', [['', 'Todos'] as [string, string]].concat(datos.actos.map((a): [string, string] => [a[0], `${lblActo(a[0])} (${a[1]})`])), 'Filtra solo los partes.')}
      {sel('maq', 'Máquina', [['', 'Todas'] as [string, string]].concat(MAQS.map((q): [string, string] => [q, q])), 'Filtra solo los partes.')}
      {sel('gt', 'Guardia', GUARDIA, 'Filtra solo las guardias.')}
      {sel('asis', 'Asistencia a partes', ASIS)}
      {sel('pruebas', 'Partes', PARTES)}
      {sel('origen', 'Origen de datos', ORIGEN)}
      {datos.rentados.size > 0 && (
        <Field etiqueta="Conductor rentado" htmlFor={id + 'rentado'} ayuda="En guardias y salidas por conductor.">
          <Select id={id + 'rentado'} value={f.rentado ? 'si' : 'no'} onChange={(e) => setF({ ...f, rentado: e.target.value === 'si' })}>{RENTADO.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select>
        </Field>
      )}
      {sel('gran', 'Agrupar gráficos por', AGRUPAR)}
    </div>
  );
}

const TEXTO_CORTO: Record<string, string> = { todo: 'Todo', '30': '30 días', '90': '90 días' };

/**
 * Barra del período: qué fechas se están mirando y cómo cambiarlas, siempre en el mismo lugar bajo el título.
 * En pantallas anchas los períodos usuales están a un clic; en celular se eligen en una hoja. Lo demás va en «Filtros».
 */
export function BarraPeriodo() {
  const { f, setF, datos, F, hoy } = useEstadisticas();
  const id = useId();
  const [hoja, setHoja] = useState<'periodo' | 'filtros' | null>(null);
  const rapidos = atajosPeriodo(datos, hoy), uso = enUso(f), rango = rangoVisible(F, f, hoy);
  // En la barra quedan los dos últimos años; el resto y los últimos 12 meses, en «Otras fechas».
  const anios = rapidos.filter(([k]) => k[0] === 'y').slice(-2).map(([k]) => k);
  const barra = rapidos.filter(([k]) => (k[0] === 'y' ? anios.includes(k) : k !== '365'));
  const libre = !f.rapido && !!(f.desde || f.hasta), fuera = libre || !barra.some(([k]) => k === f.rapido);
  const nombre = libre ? 'Otras fechas' : de(rapidos, f.rapido || 'todo');
  const elegir = (k: string) => setF(aplicarRapido(f, k, hoy));
  const fecha = (k: 'desde' | 'hasta', v: string) => { if (v !== f[k]) setF({ ...f, [k]: v, rapido: '' }); };
  const quitar = (k: Clave) => setF({ ...f, [k]: FILTROS_INICIALES[k] });
  const quitarTodos = () => setF(soloPeriodo(f));
  const conteo = `${plural(F.partes.length, 'parte', 'partes')} y ${plural(F.guardias.length, 'guardia', 'guardias')}`;
  const fechas = rango ? `Del ${fFecha(rango.desde)} al ${fFecha(rango.hasta)}` : f.desde && f.hasta ? `Del ${fFecha(f.desde)} al ${fFecha(f.hasta)}` : 'Sin fechas';
  const opcion = 'flex h-9 items-center rounded-[8px] px-3 text-[13px] whitespace-nowrap';

  return (
    <div className="@container flex flex-col gap-2">
      <div className="no-imprimir flex items-center gap-2">
        <div role="group" aria-label="Período" className="hidden items-center rounded-[11px] border border-linea bg-surf p-[3px] @[700px]:flex">
          {barra.map(([k, t]) => <button key={k} type="button" aria-pressed={f.rapido === k} aria-label={t} onClick={() => elegir(k)} className={cn(opcion, f.rapido === k ? 'bg-boton font-semibold text-white' : 'text-tinta2 hover:bg-surf2 hover:text-tinta')}>{TEXTO_CORTO[k] ?? t.replace('Año ', '')}</button>)}
          <button type="button" aria-pressed={fuera} onClick={() => setHoja('periodo')} className={cn(opcion, 'gap-1', fuera ? 'bg-boton font-semibold text-white' : 'text-tinta2 hover:bg-surf2 hover:text-tinta')}>{fuera && !libre ? nombre : 'Otras fechas'}<ChevronDown size={14} strokeWidth={TRAZO} aria-hidden /></button>
        </div>
        <button type="button" onClick={() => setHoja('periodo')} className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-linea bg-surf px-3 text-left @[700px]:hidden">
          <CalendarDays size={18} strokeWidth={TRAZO} aria-hidden className="shrink-0 text-pri" />
          <span className="min-w-0 flex-1 truncate text-[14px]"><span className="text-tinta2">Período: </span><b className="font-semibold">{nombre}</b></span>
          <ChevronDown size={16} strokeWidth={TRAZO} aria-hidden className="shrink-0 text-tinta2" />
        </button>
        <Button variante="secundario" tam="sm" className="h-11 shrink-0 @[700px]:h-[44px] @[700px]:rounded-[11px]" onClick={() => setHoja('filtros')} icono={<SlidersHorizontal size={16} strokeWidth={TRAZO} />}>Filtros{uso.length > 0 && ` (${uso.length})`}</Button>
      </div>
      <p role="status" className="text-[13px] text-tinta2">{fechas} · {conteo}</p>
      {uso.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {uso.map(([k, t]) => (
            <button key={k} type="button" onClick={() => quitar(k)} aria-label={`Quitar filtro: ${t}`} className="inline-flex min-h-8 items-center gap-1.5 rounded-[8px] bg-pri-soft px-2.5 text-[13px] font-medium text-pri-ink hover:brightness-95 max-lg:min-h-11">{t}<X size={14} strokeWidth={TRAZO} aria-hidden className="no-imprimir" /></button>
          ))}
          {uso.length > 1 && <Button variante="fantasma" tam="sm" className="no-imprimir max-lg:h-11" onClick={quitarTodos}>Quitar todos</Button>}
        </div>
      )}

      <Sheet abierto={hoja === 'periodo'} onCerrar={() => setHoja(null)} titulo="Período" descripcion={`${fechas} · ${conteo}`} pie={<Button onClick={() => setHoja(null)}>Ver resultados</Button>}>
        <ul aria-label="Períodos">
          {rapidos.map(([k, t]) => (
            <li key={k} className="border-b border-linea/70 last:border-b-0">
              <button type="button" aria-pressed={f.rapido === k} onClick={() => { elegir(k); setHoja(null); }} className={cn('flex min-h-11 w-full items-center justify-between gap-3 px-1 text-left text-[14px] hover:bg-surf2', f.rapido === k && 'font-semibold text-pri')}>{t === 'Todo' ? 'Todo el historial' : t}{f.rapido === k && <Check size={17} strokeWidth={2.25} aria-hidden />}</button>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-3">
          <Field etiqueta="Desde" htmlFor={id + 'desde'}><FechaInput id={id + 'desde'} value={f.desde} onChange={(v) => fecha('desde', v)} /></Field>
          <Field etiqueta="Hasta" htmlFor={id + 'hasta'}><FechaInput id={id + 'hasta'} value={f.hasta} onChange={(v) => fecha('hasta', v)} /></Field>
        </div>
      </Sheet>
      <Sheet abierto={hoja === 'filtros'} onCerrar={() => setHoja(null)} titulo="Filtros" descripcion="Se aplican a todas las vistas de Estadísticas."
        pie={<><Button variante="secundario" onClick={quitarTodos} disabled={!uso.length}>Limpiar</Button><Button onClick={() => setHoja(null)}>Ver resultados</Button></>}>
        <FormularioFiltros />
        <p className="text-[13px] text-tinta2">{conteo} con estos filtros.</p>
      </Sheet>
    </div>
  );
}

/** Sin datos con lo elegido: dice qué falta y ofrece la salida que corresponde (año anterior, todo el historial o quitar filtros). */
export function Vacio({ que, texto }: { que: 'partes' | 'guardias' | 'registros'; /** Reemplaza el título automático. */ texto?: string }) {
  const { f, setF, datos, hoy } = useEstadisticas();
  const anio = f.rapido[0] === 'y' ? f.rapido.slice(1) : '', previo = anio ? datos.anios.filter((a) => a < anio).pop() : undefined, conFiltros = enUso(f).length > 0;
  return (
    <div className="rounded-[14px] border border-linea bg-surf">
      <EmptyState tipo={que === 'guardias' ? 'guardias' : 'partes'}
        titulo={texto ?? (anio ? `${anio === hoy.slice(0, 4) ? 'Aún no hay' : 'No hay'} ${que} en ${anio}` : `No hay ${que} en este período`)}
        texto={conFiltros ? 'Puede deberse a los filtros en uso.' : 'Prueba con otro período.'}
        accion={(
          <div className="flex flex-wrap justify-center gap-2">
            {conFiltros && <Button onClick={() => setF(soloPeriodo(f))}>Quitar filtros</Button>}
            {previo && <Button variante={conFiltros ? 'secundario' : 'primario'} onClick={() => setF(aplicarRapido(f, 'y' + previo, hoy))}>Ver {previo}</Button>}
            {(f.desde || f.hasta) && <Button variante={conFiltros || previo ? 'secundario' : 'primario'} onClick={() => setF(aplicarRapido(f, 'todo', hoy))}>Ver todo el historial</Button>}
          </div>
        )} />
    </div>
  );
}

/** Todo lo que saca información de la pantalla: informe personalizado, el de Ayudantía, los demás PDF e imprimir. */
export function MenuExportar({ onInforme }: { onInforme: () => void }) {
  const nav = useNavigate();
  const op = 'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 text-[14px] font-medium outline-none data-[highlighted]:bg-surf2';
  const I = { size: 18, strokeWidth: TRAZO, 'aria-hidden': true, className: 'text-tinta2' };
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild><Button variante="secundario" tam="sm" className="h-11 xl:h-9" icono={<Download size={16} strokeWidth={TRAZO} />}>Exportar</Button></DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-[240px] rounded-[14px] border border-linea bg-surf p-2 sombra">
          <DropdownMenu.Item className={op} onSelect={() => nav(`${BASE_ESTADISTICAS}/informe`)}><FileSliders {...I} />Crear informe personalizado</DropdownMenu.Item>
          <DropdownMenu.Item className={op} onSelect={() => setTimeout(onInforme)}><FileText {...I} />Informe de Ayudantía</DropdownMenu.Item>
          <DropdownMenu.Item className={op} onSelect={() => nav(`${BASE_ESTADISTICAS}/pdfs`)}><FileStack {...I} />Todos los informes en PDF</DropdownMenu.Item>
          <DropdownMenu.Item className={op} onSelect={() => setTimeout(() => window.print(), 50)}><Printer {...I} />Imprimir esta pantalla</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
