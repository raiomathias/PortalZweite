import { useId, useMemo, useState } from 'react';
import { ChevronDown, FileText, Printer, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Badge, Button, Card, Chip, FechaInput, Field, Select, Sheet, TRAZO } from '@/components/ui';
import { fFecha } from '@/lib/fechas';
import { cn } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { aplicarRapido, FILTROS_INICIALES, filtrosActivos, lblActo, MAQS, opcionesRapido, resumenFiltro, type DatosStats, type Filtrado, type Filtros } from '@/lib/estadisticas';

const PARTES: Array<[Filtros['pruebas'], string]> = [['reales', 'Solo reales'], ['pruebas', 'Solo de prueba'], ['todas', 'Todos']];
const ORIGEN: Array<[Filtros['origen'], string]> = [['todos', 'Todos'], ['excel', 'Histórico (Excel)'], ['app', 'Registrados en la app']];
const GUARDIA: Array<[string, string]> = [['', 'Diurna y nocturna'], ['Diurna', 'Solo diurna'], ['Nocturna', 'Solo nocturna']];
const ASIS: Array<[Filtros['asis'], string]> = [['todas', 'Llamado y cuartel'], ['llamado', 'Solo al llamado'], ['cuartel', 'Solo cubriendo cuartel']];
const RENTADO: Array<[string, string]> = [['no', 'Ocultar'], ['si', 'Mostrar']];
const AGRUPAR: Array<[Filtros['gran'], string]> = [['auto', 'Automático'], ['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']];
const de = <T extends string>(ops: Array<[T, string]>, v: string) => ops.find((o) => o[0] === v)?.[1] ?? v;

/** Etiquetas cortas de los filtros en uso (para ver de un vistazo qué se está mirando, también al imprimir). */
function etiquetas(f: Filtros, d: DatosStats): string[] {
  const periodo = f.rapido ? de(opcionesRapido(d), f.rapido) : f.desde || f.hasta ? `${f.desde ? fFecha(f.desde) : 'Inicio'} → ${f.hasta ? fFecha(f.hasta) : 'hoy'}` : 'Todo';
  const r = [periodo, f.pruebas === 'todas' ? 'Partes reales y de prueba' : de(PARTES, f.pruebas)];
  if (f.origen !== 'todos') r.push(de(ORIGEN, f.origen));
  if (f.acto) r.push('Acto ' + f.acto);
  if (f.maq) r.push(f.maq);
  if (f.gt) r.push('Guardia ' + f.gt.toLowerCase());
  if (f.asis && f.asis !== 'todas') r.push('Asistencia: ' + de(ASIS, f.asis).toLowerCase());
  if (f.rentado) r.push('Con conductor rentado');
  if (f.gran !== 'auto') r.push('Por ' + de(AGRUPAR, f.gran).toLowerCase());
  return r;
}

function Formulario({ f, setF, datos, hoy }: { f: Filtros; setF: (f: Filtros) => void; datos: DatosStats; hoy: string }) {
  const id = useId();
  const rapidos = useMemo(() => opcionesRapido(datos), [datos]);
  const set = <K extends keyof Filtros>(k: K, v: Filtros[K]) => setF({ ...f, [k]: v, ...(k === 'desde' || k === 'hasta' ? { rapido: '' } : {}) });
  const sel = <T extends string>(k: Exclude<keyof Filtros, 'rentado'>, etiqueta: string, ops: Array<[T, string]>) => (
    <Field etiqueta={etiqueta} htmlFor={id + k}>
      <Select id={id + k} value={f[k]} onChange={(e) => set(k, e.target.value as never)}>{ops.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select>
    </Field>
  );
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-tinta2">Período</span>
        <div role="group" aria-label="Período rápido" className="flex flex-wrap gap-1.5">
          {rapidos.map(([k, t]) => <Chip key={k} activo={f.rapido === k} contorno className="h-11 lg:h-9" onClick={() => setF(aplicarRapido(f, k, hoy))}>{t}</Chip>)}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Field etiqueta="Desde" htmlFor={id + 'desde'}><FechaInput id={id + 'desde'} value={f.desde} onChange={(v) => { if (v !== f.desde) set('desde', v); }} /></Field>
        <Field etiqueta="Hasta" htmlFor={id + 'hasta'}><FechaInput id={id + 'hasta'} value={f.hasta} onChange={(v) => { if (v !== f.hasta) set('hasta', v); }} /></Field>
        {sel('pruebas', 'Partes', PARTES)}
        {sel('origen', 'Origen de datos', ORIGEN)}
        {sel('acto', 'Tipo de acto', [['', 'Todos'] as [string, string]].concat(datos.actos.map((a): [string, string] => [a[0], `${lblActo(a[0])} (${a[1]})`])))}
        {sel('maq', 'Máquina', [['', 'Todas'] as [string, string]].concat(MAQS.map((q): [string, string] => [q, q])))}
        {sel('gt', 'Guardia', GUARDIA)}
        {sel('asis', 'Asistencia a partes', ASIS)}
        {datos.rentados.size > 0 && (
          <Field etiqueta="Conductor rentado" htmlFor={id + 'rentado'} ayuda="En guardias y salidas por conductor.">
            <Select id={id + 'rentado'} value={f.rentado ? 'si' : 'no'} onChange={(e) => set('rentado', e.target.value === 'si')}>{RENTADO.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select>
          </Field>
        )}
        {sel('gran', 'Agrupar por', AGRUPAR)}
      </div>
    </div>
  );
}

/** Filtros de Estadísticas: panel plegable en escritorio y hoja «Filtros (n)» en celular. Compartidos por todas las secciones. */
export function PanelFiltros({ f, setF, datos, F, hoy, onInforme }: { f: Filtros; setF: (f: Filtros) => void; datos: DatosStats; F: Filtrado; hoy: string; onInforme: () => void }) {
  const esc = useEsEscritorio();
  const [plegado, setPlegado] = useState(false);
  const [hoja, setHoja] = useState(false);
  const n = filtrosActivos(f);
  const chips = etiquetas(f, datos);
  const limpiar = () => setF(FILTROS_INICIALES);
  const acciones = (
    <div className="no-imprimir flex flex-wrap gap-1.5">
      {n > 0 && <Button variante="fantasma" tam="sm" onClick={limpiar} icono={<RotateCcw size={16} strokeWidth={TRAZO} />}>Limpiar filtros</Button>}
      <Button variante="secundario" tam="sm" onClick={onInforme} icono={<FileText size={16} strokeWidth={TRAZO} />}>Informe PDF</Button>
      <Button variante="secundario" tam="sm" onClick={() => window.print()} icono={<Printer size={16} strokeWidth={TRAZO} />}>Imprimir pantalla</Button>
    </div>
  );
  const resumen = <p className="min-w-0 text-[12.5px] text-tinta2 lg:flex-1 lg:basis-[260px]" role="status">{resumenFiltro(F)}</p>;
  const cinta = <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">{chips.map((c) => <Chip key={c} como="span" className="h-7 text-[12px]">{c}</Chip>)}</div>;
  return (
    <>
      <p className="hidden text-[12px] print:block">Filtros: {chips.join(' · ')}. {resumenFiltro(F)}</p>
      {esc ? (
        <Card className="no-imprimir flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal size={18} strokeWidth={TRAZO} className="shrink-0 text-tinta2" />
            <h3 className="titulo text-[17px]">Filtros</h3>
            {n > 0 && <Badge tono="pri" className="tabular-nums">{n}</Badge>}
            {plegado ? cinta : <span className="flex-1" />}
            <Button variante="fantasma" tam="sm" aria-expanded={!plegado} onClick={() => setPlegado((p) => !p)} icono={<ChevronDown size={16} strokeWidth={TRAZO} className={cn('transition-transform', !plegado && 'rotate-180')} />}>{plegado ? 'Mostrar filtros' : 'Ocultar filtros'}</Button>
          </div>
          {!plegado && <Formulario f={f} setF={setF} datos={datos} hoy={hoy} />}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-linea pt-3">{resumen}{acciones}</div>
        </Card>
      ) : (
        <div className="no-imprimir flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <Button variante="secundario" className="shrink-0" onClick={() => setHoja(true)} icono={<SlidersHorizontal size={18} strokeWidth={TRAZO} />}>Filtros ({n})</Button>
            {cinta}
          </div>
          {resumen}
          {acciones}
          <Sheet abierto={hoja} onCerrar={() => setHoja(false)} titulo={`Filtros (${n})`} descripcion="Se aplican a todas las secciones."
            pie={<><Button variante="secundario" onClick={limpiar} disabled={!n}>Limpiar</Button><Button onClick={() => setHoja(false)}>Ver resultados</Button></>}>
            <Formulario f={f} setF={setF} datos={datos} hoy={hoy} />
            <p className="text-[12.5px] text-tinta2" role="status">{resumenFiltro(F)}</p>
          </Sheet>
        </div>
      )}
    </>
  );
}
