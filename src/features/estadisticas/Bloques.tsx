/** Dibuja los bloques que calcula `lib/estadisticas` (KPIs, tarjetas, gráficos y tablas). */
import { useMemo, useState, type ReactNode } from 'react';
import { ChartColumn, ChevronDown, Table2 } from 'lucide-react';
import { Badge, Button, Card, DataTable, EmptyState, KPI, Kpis, TRAZO, type Columna } from '@/components/ui';
import { fFecha } from '@/lib/fechas';
import { cn, colorMaquina } from '@/lib/formato';
import { CATS, nf, pct, totales, type Bloque, type ColTabla, type Fila, type Kpi } from '@/lib/estadisticas';
import { BarrasH, Calor, Columnas, Dona, Lineas, TablaSimple } from './graficos';
import { useEstadisticas } from './contexto';

type De<T extends Bloque['tipo']> = Extract<Bloque, { tipo: T }>;
const GRAFICOS = ['columnas', 'lineas', 'dona', 'barras', 'calor'];

export function TarjetasKpi({ items }: { items: Kpi[] }) {
  return (
    <Kpis>
      {items.map((k) => <KPI key={k.etiqueta} etiqueta={k.etiqueta} valor={k.num != null ? k.num : k.texto} detalle={k.detalle || undefined}
        className={cn('es-tarjeta', k.num == null && k.texto.length > 9 && '[&>div:nth-child(2)]:pt-1 [&>div:nth-child(2)]:text-[19px] [&>div:nth-child(2)]:[overflow-wrap:anywhere]')} />)}
    </Kpis>
  );
}

/** Datos de un gráfico como tabla (alternativa accesible «Ver tabla»). */
function comoTabla(b: Bloque): { cols: string[]; filas: Array<Array<string | number>> } | null {
  switch (b.tipo) {
    case 'columnas': case 'lineas': {
      const total = b.tipo === 'columnas' && b.apilado && b.series.length > 1;
      return {
        cols: ['Período', ...b.series.map((s) => s.n), ...(total ? ['Total'] : [])],
        filas: b.labels.map((l, i) => [l, ...b.series.map((s) => (s.v[i] == null ? '—' : (s.v[i] as number))), ...(total ? [b.series.reduce((t, s) => t + (s.v[i] || 0), 0)] : [])]),
      };
    }
    case 'dona': { const tot = b.items.reduce((s, i) => s + i.v, 0); return { cols: ['Categoría', 'Cantidad', '%'], filas: b.items.map((i) => [i.label, i.v, nf(pct(i.v, tot)) + ' %']) }; }
    case 'barras': return { cols: ['Nombre', 'Cantidad'], filas: b.items.map((i) => [i.label, i.txt != null ? i.txt : i.v]) };
    case 'calor': return { cols: ['', ...b.cols], filas: b.filas.map((r, i) => [r, ...b.M[i]]) };
    default: return null;
  }
}

/** Tablas que son un ranking de personas: llevan el número de posición a la izquierda del nombre. */
const esRanking = (id: string) => id === 'top' || /^(gen|grp|guardias$|cond$)/.test(id);
/** Las salidas sin conductor registrado no son de nadie: no ocupan puesto. */
const conClave = (f: Fila) => !!f.c;

function TablaBloque({ b }: { b: De<'tabla'> }) {
  const { hoy } = useEstadisticas();
  const columnas = useMemo(() => b.cols.map((c: ColTabla): Columna<Fila> => ({
    k: c.k, t: c.t, num: c.num,
    render: c.fmt === 'fecha' ? (f) => fFecha(f[c.k] as string | null)
      : c.fmt === 'cat' ? (f) => CATS[f[c.k] as string] || (f[c.k] as string) || '—'
      : c.fmt === 'pct' ? (f) => (f[c.k] == null ? '—' : nf(f[c.k] as number) + ' %')
      : c.num ? (f) => (f[c.k] == null || f[c.k] === '' ? '—' : nf(f[c.k] as number)) : undefined,
  })), [b.cols]);
  // Si el orden inicial es por un dato que no se muestra como columna, se ordena antes (de mayor a menor), como en la versión anterior.
  const enColumnas = !!b.orden && b.cols.some((c) => c.k === b.orden);
  const filas = useMemo(() => {
    if (!b.orden || enColumnas) return b.filas;
    const k = b.orden;
    return b.filas.slice().sort((x, y) => (typeof x[k] === 'number' && typeof y[k] === 'number' ? (y[k] as number) - (x[k] as number) : String(y[k] ?? '').localeCompare(String(x[k] ?? ''), 'es')));
  }, [b.filas, b.orden, enColumnas]);
  return <DataTable key={b.id} puesto={b.orden && esRanking(b.id) ? { k: b.orden, cuenta: conClave } : undefined} columnas={columnas} filas={filas} orden={enColumnas ? b.orden : undefined} dir={-1} limite={b.limite} csv={`estadisticas_${b.csv}_${hoy}.csv`} vacio="Sin filas." />;
}

function Desplegable({ resumen, children }: { resumen: string; children: ReactNode }) {
  return (
    <details className="group text-[13px]">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold text-pri [&::-webkit-details-marker]:hidden"><ChevronDown size={16} strokeWidth={TRAZO} className="transition-transform group-open:rotate-180" />{resumen}</summary>
      <p className="pb-1 text-[12.5px] leading-relaxed [overflow-wrap:anywhere] text-tinta2">{children}</p>
    </details>
  );
}

function Hijo({ b, tabla }: { b: Bloque; tabla: boolean }) {
  if (tabla) { const t = comoTabla(b); if (t) return <TablaSimple {...t} />; }
  switch (b.tipo) {
    case 'columnas': return <Columnas labels={b.labels} series={b.series} apilado={b.apilado} alto={b.alto} aria={b.aria} />;
    case 'lineas': return <Lineas labels={b.labels} series={b.series} aria={b.aria} />;
    case 'dona': return <Dona items={b.items} centro={b.centro} />;
    case 'barras': return <BarrasH items={b.items} />;
    case 'calor': return <Calor filas={b.filas} cols={b.cols} M={b.M} />;
    case 'tabla': return <TablaBloque b={b} />;
    case 'calidad': return (
      <ul className="flex flex-col">
        {b.filas.map((f) => (
          <li key={f.t} className="flex flex-wrap items-center gap-x-3 border-b border-linea py-1.5 last:border-b-0">
            <span className="min-w-0 flex-1 text-[13.5px]">{f.t}</span><Badge tono={f.n ? 'aviso' : 'exito'} className="tabular-nums">{nf(f.n)}</Badge>
            {f.detalle && <div className="w-full"><Desplegable resumen="Ver códigos">{f.detalle}</Desplegable></div>}
          </li>
        ))}
      </ul>
    );
    case 'mini': return (
      <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2.5">
        {b.items.map((i) => (
          <div key={i.q} className="rounded-[12px] bg-surf2 px-3 py-2.5">
            <div className="titulo flex items-center gap-1.5 text-[17px]"><i aria-hidden className="size-2.5 rounded-[3px]" style={{ background: colorMaquina(i.q) }} />{i.q}</div>
            {i.lineas.map((l) => <div key={l} className="text-[12.5px] text-tinta2">{l}</div>)}
          </div>
        ))}
      </div>
    );
    case 'nota': return <p className="text-[12.5px] text-tinta2">{b.texto}</p>;
    case 'texto': return <p className="text-[13.5px]">{b.texto}</p>;
    case 'h4': return <h4 className="eyebrow mt-1">{b.texto}</h4>;
    case 'detalle': return <Desplegable resumen={b.resumen}>{b.texto}</Desplegable>;
    default: return <Bloques bloques={[b]} />;
  }
}

function Tarjeta({ b, ranuras }: { b: De<'tarjeta'>; ranuras?: Record<string, ReactNode> }) {
  const [tabla, setTabla] = useState(false);
  const conGrafico = b.hijos.some((h) => GRAFICOS.includes(h.tipo));
  return (
    <Card className="es-tarjeta flex min-w-0 flex-col gap-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1"><h3 className="titulo text-[17px] leading-tight text-balance">{b.titulo}</h3>{b.sub && <p className="mt-0.5 text-[12.5px] text-tinta2">{b.sub}</p>}</div>
        {conGrafico && (
          <Button variante="fantasma" tam="sm" className="no-imprimir -mt-1 -mr-1.5 shrink-0" aria-pressed={tabla} onClick={() => setTabla((t) => !t)}
            icono={tabla ? <ChartColumn size={16} strokeWidth={TRAZO} /> : <Table2 size={16} strokeWidth={TRAZO} />}>{tabla ? 'Ver gráfico' : 'Ver tabla'}</Button>
        )}
      </div>
      {b.id && ranuras?.[b.id]}
      {b.hijos.map((h, i) => <Hijo key={i} b={h} tabla={tabla} />)}
    </Card>
  );
}

/** `ranuras` permite insertar controles propios de la sección dentro de una tarjeta (por su `id`). */
export function Bloques({ bloques, ranuras }: { bloques: Bloque[]; ranuras?: Record<string, ReactNode> }) {
  return (
    <>
      {bloques.map((b, i) => {
        switch (b.tipo) {
          case 'kpis': return <TarjetasKpi key={i} items={b.items} />;
          case 'tarjeta': return <Tarjeta key={b.titulo} b={b} ranuras={ranuras} />;
          case 'fila': return <div key={i} className="grid gap-3 lg:grid-cols-2">{b.hijos.map((h, j) => (h.tipo === 'tarjeta' ? <Tarjeta key={h.titulo} b={h} ranuras={ranuras} /> : <Hijo key={j} b={h} tabla={false} />))}</div>;
          case 'vacio': return <Card key={i}><EmptyState tipo={/guardias/i.test(b.titulo) ? 'guardias' : /persona/i.test(b.titulo) ? 'busqueda' : 'partes'} titulo={b.titulo} texto={b.texto} /></Card>;
          default: return <Hijo key={i} b={b} tabla={false} />;
        }
      })}
    </>
  );
}

/** Envoltura de una sección: totales del período arriba (salvo Resumen y Asistencia por llamado) y su contenido. */
export function Seccion({ conTotales = true, children }: { conTotales?: boolean; children: ReactNode }) {
  const { F, f } = useEstadisticas();
  return (
    <div className="flex flex-col gap-3">
      {conTotales && <TarjetasKpi items={totales(F, f)} />}
      {children}
    </div>
  );
}
