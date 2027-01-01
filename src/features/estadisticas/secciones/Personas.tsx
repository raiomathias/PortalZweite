import { useMemo } from 'react';
import { DataTable, Segmented, type Columna } from '@/components/ui';
import { CATS, nf, nombre, pct, personasTabla, sAsistencia, type FilaPersona } from '@/lib/estadisticas';
import { leerBloques } from '@/lib/estadisticasVistas';
import { fFecha } from '@/lib/fechas';
import { fNum, plural } from '@/lib/formato';
import { useEsEscritorio, useImprimiendo } from '@/lib/hooks';
import { enHoras, horasPorPersona, txtHoras, type Horas } from '@/lib/horasHombre';
import { OPCIONES_CATEGORIA, useEstadisticas, type DatoPersonas } from '../contexto';
import { Vacio } from '../Filtros';
import { BarraHoras, Desplegable, Hoja, NombrePersona, Plegable, Selector, Tramo } from '../piezas';
import { AsistenciaPorCategoria, CuantosVan } from './Asistencia';
import { Aspirantes, Canjes } from './Grupo';

type Persona = Pick<FilaPersona, 'c' | 'n' | 'cat' | 'partes' | 'pct' | 'll' | 'cu' | 'g' | 'gn' | 'gd' | 'cumpl' | 'just' | 'falla' | 'apoyo' | 'atr' | 'atrMin' | 'comb' | 'ult'> & { h: Horas; total: number } & Record<string, unknown>;
const SIN_HORAS: Horas = { total: 0, llamado: 0, cuartel: 0 };
const DATO: Record<DatoPersonas, { k: 'partes' | 'total' | 'g'; texto: string; cuenta: (f: Persona) => boolean }> = {
  asistencia: { k: 'partes', texto: 'Partes a los que asistió cada persona.', cuenta: (f) => f.partes > 0 },
  horas: { k: 'total', texto: 'Duración de cada parte al que asistió, sumada.', cuenta: (f) => f.total > 0 },
  guardias: { k: 'g', texto: 'Guardias en que estuvo de turno y presente.', cuenta: (f) => f.g > 0 },
};

/** Valor con su barra, proporcional al mayor de la lista. */
function BarraDato({ v, max }: { v: number; max: number }) {
  return <span className="flex items-center justify-end gap-2.5"><span aria-hidden className="h-1.5 min-w-0 flex-1"><i className="block h-full rounded-r-[3px] bg-c1" style={{ width: `${(v / max) * 100}%`, minWidth: v ? 2 : 0 }} /></span><b className="min-w-[36px] text-right font-semibold tabular-nums">{fNum(v)}</b></span>;
}

/** Personas: todo el personal en una sola lista, por asistencia, horas o guardias. Cada nombre abre su ficha. */
export default function Personas() {
  const { F, ctx, datos, hoy, op, setOp } = useEstadisticas();
  const pantallaAncha = useEsEscritorio(), imprimiendo = useImprimiendo(), esc = pantallaAncha || imprimiendo;
  const cat = op.perCat === 'todas' ? null : op.perCat, dato = DATO[op.perDato];
  const filas = useMemo((): Persona[] => {
    const horas = new Map(horasPorPersona(F.partes, datos, cat).map((x) => [x.c, x])), l = personasTabla(F, datos, cat), estan = new Set(l.map((x) => x.c));
    const nada = { partes: 0, pct: 0, ll: 0, cu: 0, g: 0, gn: 0, gd: 0, cumpl: null, just: 0, falla: 0, apoyo: 0, atr: 0, atrMin: 0, comb: 0, ult: null };
    // Quien no participó también está en la lista, para poder encontrarlo y abrir su ficha.
    const resto = Object.keys(datos.P).filter((c) => !estan.has(c) && (!cat || datos.P[c].cat === cat)).map((c) => ({ ...nada, c, n: nombre(datos, c), cat: datos.P[c].cat }));
    return [...l, ...resto].map((x) => { const h = horas.get(x.c) ?? SIN_HORAS; return { ...x, h, total: h.total }; }).sort((a, b) => a.n.localeCompare(b.n, 'es'));
  }, [F, datos, cat]);
  const max = Math.max(1, ...filas.map((f) => f[dato.k]));
  const falta = useMemo(() => (F.partes.length ? leerBloques(sAsistencia(F, ctx, 'todas')).de('Asistencia por persona', 'detalle')[0] : undefined), [F, ctx]);

  const columnas = useMemo((): Columna<Persona>[] => {
    const bajo = (f: Persona) => {
      const quien = `${f.c} · ${CATS[f.cat] || f.cat || 'Sin categoría'}`;
      if (esc) return quien;
      return <>{quien}<br />{op.perDato === 'asistencia' ? `${fNum(f.ll)} al llamado · ${fNum(f.cu)} en cuartel` : op.perDato === 'horas' ? plural(f.partes, 'parte', 'partes') : `${fNum(f.gn)} noct. · ${fNum(f.gd)} diurnas${f.just + f.falla ? ` · ${plural(f.just + f.falla, 'inasistencia', 'inasistencias')}` : ''}`}</>;
    };
    const ver = (d: DatoPersonas) => op.perDato === d;
    const num = (k: keyof Persona & string, t: string, d: DatoPersonas[], extra: Partial<Columna<Persona>> = {}): Columna<Persona> => ({ k, t, num: true, oculta: !esc || !d.includes(op.perDato), ...extra });
    const h = (k: 'llamado' | 'cuartel', t: string): Columna<Persona> => ({ k: 'h_' + k, t, num: true, oculta: !esc || !ver('horas'), valor: (f) => enHoras(f.h[k]), render: (f) => txtHoras(f.h[k]) });
    const ancho = esc ? '26%' : '32%';
    return [
      { k: 'n', t: 'Nombre', render: (f) => <><NombrePersona clave={f.c}>{f.n}</NombrePersona><span className="block text-[12px] text-tinta2">{bajo(f)}</span></> },
      { k: 'c', t: 'Clave', oculta: true }, { k: 'cat', t: 'Categoría', oculta: true, valor: (f) => CATS[f.cat] || f.cat },
      num('partes', 'Partes', ['horas', 'asistencia'], ver('asistencia') ? { oculta: false, ancho, render: (f) => <BarraDato v={f.partes} max={max} /> } : {}),
      num('pct', '% de los partes', ['asistencia'], { render: (f) => `${nf(f.pct)} %` }), num('ll', 'Al llamado', ['asistencia']), num('cu', 'En cuartel', ['asistencia']),
      h('llamado', 'Horas al llamado'), h('cuartel', 'Horas en cuartel'),
      num('total', 'Horas hombre', ['horas'], { oculta: !ver('horas'), ancho, valor: (f) => enHoras(f.total), render: (f) => <BarraHoras h={f.h} max={max} /> }),
      num('g', 'Guardias', ['asistencia', 'guardias'], ver('guardias') ? { oculta: false, ancho, render: (f) => <BarraDato v={f.g} max={max} /> } : {}),
      num('comb', 'Partes + guardias', ['asistencia']),
      num('gn', 'Nocturnas', ['guardias']), num('gd', 'Diurnas', ['guardias']), num('cumpl', 'Cumplimiento', ['guardias'], { render: (f) => (f.cumpl == null ? '—' : `${nf(f.cumpl)} %`) }),
      num('just', 'Inas. justif.', ['guardias']), num('falla', 'Inas. injustif.', ['guardias']), num('apoyo', 'Apoyos', ['guardias']), num('atrMin', 'Min. de atraso', ['guardias']),
      { k: 'ult', t: 'Última asistencia', oculta: !esc || !ver('asistencia'), render: (f) => <span className="whitespace-nowrap">{fFecha(f.ult)}</span> },
    ];
  }, [esc, op.perDato, max]);

  if (!F.partes.length && !F.guardias.length) return <Vacio que="registros" />;
  const con = filas.filter(dato.cuenta).length;
  return (
    <>
      <Hoja>
        <Tramo>
          <div className="no-imprimir mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Segmented<DatoPersonas> etiqueta="Mostrar" valor={op.perDato} onCambio={(v) => setOp({ perDato: v })} className="max-sm:w-full [&>button]:px-4 max-lg:[&>button]:h-11"
              opciones={[{ valor: 'asistencia', texto: 'Asistencia' }, { valor: 'horas', texto: 'Horas' }, { valor: 'guardias', texto: 'Guardias' }]} />
            <Selector etiqueta="Categoría" valor={op.perCat} opciones={OPCIONES_CATEGORIA} onCambio={(v) => setOp({ perCat: v })} />
          </div>
          <p className="mb-3 text-[13px] text-tinta2">{dato.texto} {fNum(con)} de {plural(filas.length, 'persona', 'personas')} ({nf(pct(con, filas.length || 1), 0)} %). Toca un nombre para ver su ficha.</p>
          <DataTable key={op.perDato + op.perCat + esc} plana densa={op.perDato !== 'horas'} puesto={{ k: dato.k, cuenta: dato.cuenta }} columnas={columnas} filas={filas} orden={dato.k} limite={esc ? 20 : 15} buscarTexto="Buscar por nombre o clave" csv={`personas_${op.perDato}_${hoy}.csv`} vacio="Nadie coincide." />
          {!cat && falta && <Desplegable resumen="Sin ninguna asistencia ni guardia en el período">{falta.texto}</Desplegable>}
        </Tramo>
        {!cat && F.partes.length > 0 && <Plegable titulo="Por categoría y en el tiempo" detalle="Cuánto asisten activos, honorarios, canjes y aspirantes."><AsistenciaPorCategoria /></Plegable>}
        {!cat && F.partes.length > 0 && <Plegable titulo="Cuántos van a cada parte"><CuantosVan /></Plegable>}
      </Hoja>
      {cat === 'confederados' && <Canjes />}
      {cat === 'aspirantes' && <Aspirantes />}
    </>
  );
}
