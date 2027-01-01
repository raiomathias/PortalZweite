import { useId, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Copy, Download, FileText, Lock, RotateCcw } from 'lucide-react';
import { useDirectorio } from '@/auth/sesion';
import { Avatar, Badge, Buscador, Button, Chip, EmptyState, FechaInput, Field, IconButton, MarcaCuartel, Select, Sheet, Textarea, TRAZO, useToast } from '@/components/ui';
import { fFecha, sumarDias } from '@/lib/fechas';
import { cn, descargarCSV, fNum, nombreCorto, plural } from '@/lib/formato';
import { useRetardo } from '@/lib/hooks';
import { concentracion } from '@/lib/estadisticasVistas';
import { enHoras, horasDeParte, horasPorParte, txtHoras } from '@/lib/horasHombre';
import { aplicarRapido, CAT_ORD, CATS, fmtDur, nf, llAsistentes, llCsv, llLimite, llPartes, llTextoLista, type AsistenteLlamado, type ParteStats } from '@/lib/estadisticas';
import { useEstadisticas, type OrdenPartes } from '../contexto';
import { Hoja, Tramo, useVerParte } from '../piezas';

/** Copia al portapapeles; si el navegador no lo permite, usa el método antiguo. Devuelve si lo logró. */
async function copiarTexto(txt: string): Promise<boolean> {
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(txt); return true; } } catch { /* sigue con el respaldo */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove();
    return ok;
  } catch { return false; }
}

function Asistentes({ lista }: { lista: AsistenteLlamado[] }) {
  const { fotoDe } = useDirectorio();
  const grupos = useMemo(() => {
    const cats = CAT_ORD.concat(Array.from(new Set(lista.map((a) => a.cat))).filter((c) => !CAT_ORD.includes(c)));
    return cats.map((c) => ({ c, personas: lista.filter((a) => a.cat === c) })).filter((g) => g.personas.length);
  }, [lista]);
  if (!lista.length) return <p className="text-[13px] text-tinta2">Este parte no tiene asistencia registrada.</p>;
  return (
    <>
      {grupos.map((g) => (
        <div key={g.c}>
          <div className="eyebrow mb-1.5">{CATS[g.c] || g.c || 'Sin categoría'} · {g.personas.length}</div>
          <ul className="flex flex-wrap gap-1.5">
            {g.personas.map((a) => <li key={a.c}><Chip como="span" contorno className="pl-1 text-tinta"><Avatar tam="xs" nombre={a.n} clave={a.c} foto={fotoDe(a.c)} />{nombreCorto(a.n)} <span className="tabular-nums text-tinta3">{a.c}</span>{a.cu && <MarcaCuartel />}</Chip></li>)}
          </ul>
        </div>
      ))}
    </>
  );
}

/** Un parte de la lista: la fila completa abre y cierra su asistencia; las acciones aparecen al abrirlo. */
function FilaLlamado({ p, conHoras, abiertoInicial, onCopiar, onFicha, onPdf }: { p: ParteStats; /** A la derecha van las horas hombre en vez de los asistentes. */ conHoras: boolean; abiertoInicial: boolean; onCopiar: (p: ParteStats) => void; onFicha: (id: number) => void; onPdf: (id: number) => void }) {
  const { datos } = useEstadisticas();
  const lista = useMemo(() => llAsistentes(datos, p), [datos, p]), h = conHoras ? horasDeParte(p) : null;
  const [abierto, setAbierto] = useState(abiertoInicial);
  const id = useId();
  const csv = () => { const c = llCsv(datos, p); descargarCSV(c.nombre, c.filas); };
  const accion = 'h-11 lg:h-9', I = { size: 16, strokeWidth: TRAZO };
  return (
    <li className="es-tarjeta border-t border-linea first:border-t-0">
      <h3>
        <button type="button" aria-expanded={abierto} aria-controls={id} onClick={() => setAbierto((a) => !a)} className="-mx-2 flex w-[calc(100%+16px)] items-center gap-3 rounded-[8px] px-2 py-3 text-left hover:bg-surf2">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] leading-snug font-semibold [overflow-wrap:anywhere]">{p.c || 'Parte #' + p.id} · {p.t || 'Sin tipo de acto'}{p.p && <Badge tono="aviso" className="ml-2">PRUEBA</Badge>}</span>
            <span className="mt-0.5 block text-[13px] font-normal text-tinta2"><span className="tabular-nums">{fFecha(p.f)}{p.hi ? ` · ${p.hi}` : ''}{p.ht ? `–${p.ht}` : ''}</span> · {p.d || 'Sin dirección'} · {p.mq.join(', ') || 'Sin máquinas'}</span>
          </span>
          <span className="shrink-0 text-right leading-tight"><b className="titulo block text-[20px] tabular-nums">{!conHoras ? fNum(p.na) : h ? txtHoras(h.total) : '—'}</b><span className="text-[12px] font-normal text-tinta2">{!conHoras ? (p.na === 1 ? 'asistente' : 'asistentes') : h ? `${fmtDur(p.dur)} × ${p.na}` : 'sin duración'}</span></span>
          <ChevronDown size={18} strokeWidth={TRAZO} aria-hidden className={cn('shrink-0 text-tinta2 transition-transform', abierto && 'rotate-180')} />
        </button>
      </h3>
      <div id={id} hidden={!abierto} className="pb-5">
        {abierto && (
          <div className="flex flex-col gap-3">
            <Asistentes lista={lista} />
            <div className="no-imprimir mt-1 flex flex-wrap gap-1.5">
              {lista.length > 0 && <Button variante="secundario" tam="sm" className={accion} onClick={() => onCopiar(p)} icono={<Copy {...I} />}>Copiar lista</Button>}
              {lista.length > 0 && <Button variante="secundario" tam="sm" className={accion} onClick={csv} icono={<Download {...I} />}>Excel</Button>}
              <Button variante="secundario" tam="sm" className={accion} onClick={() => onFicha(p.id)} icono={<ClipboardList {...I} />}>Ficha completa</Button>
              <Button variante="secundario" tam="sm" className={accion} onClick={() => onPdf(p.id)} icono={<FileText {...I} />}>PDF</Button>
            </div>
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * Partes y quiénes asistieron, de solo lectura. Muestra los del período y filtros en uso; si se elige un día, busca ese día
 * en todos los partes aunque quede fuera del período.
 */
export default function Llamados() {
  const { datos, f, F, hoy, op, setOp, setF } = useEstadisticas();
  const toast = useToast();
  const L = op.llamado;
  const q = useRetardo(L.q, 200);
  const [verFicha, paneles, verPdf] = useVerParte();
  const [manual, setManual] = useState<string | null>(null);
  const busqueda = useMemo(() => ({ fecha: L.fecha, q }), [L.fecha, q]);
  const base = useMemo(() => (L.fecha ? datos : { ...datos, partes: F.partes }), [datos, F, L.fecha]);
  const horas = useMemo(() => horasPorParte(F.partes), [F]), conc = useMemo(() => concentracion(horas), [horas]);
  const partes = useMemo(() => {
    const l = llPartes(base, busqueda, L.fecha ? f.pruebas : 'todas'), h = (p: ParteStats) => horasDeParte(p)?.total ?? -1;
    return op.parOrden === 'horas' ? l.sort((a, b) => h(b) - h(a)) : op.parOrden === 'asistentes' ? l.sort((a, b) => b.na - a.na) : l;
  }, [base, busqueda, L.fecha, f.pruebas, op.parOrden]);
  const csv = () => descargarCSV(`partes_${L.fecha || hoy}.csv`, [['Parte', 'Fecha', 'Hora de inicio', 'Hora de término', 'Acto', 'Dirección', 'Máquinas', 'Asistentes', 'Duración (min)', 'Horas al llamado', 'Horas en cuartel', 'Horas hombre'],
    ...partes.map((p) => { const h = horasDeParte(p); return [p.c || `#${p.id}`, fFecha(p.f), p.hi, p.ht, p.t, p.d, p.mq.join(', '), p.na, p.dur, ...(h ? [enHoras(h.llamado), enHoras(h.cuartel), enHoras(h.total)] : ['', '', ''])]; })]);
  const lim = llLimite(busqueda), visibles = partes.slice(0, lim);
  const set = (c: Partial<typeof L>) => setOp({ llamado: { ...L, ...c } });
  const mover = (n: number) => set({ fecha: sumarDias(L.fecha || hoy, n) });
  const copiar = async (p: ParteStats) => {
    const txt = llTextoLista(datos, p);
    if (await copiarTexto(txt)) toast.ok('Lista copiada.'); else setManual(txt);
  };

  return (
    <>
      <Hoja>
       <Tramo className="flex flex-col gap-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-tinta2">Toca un parte para ver quiénes asistieron. Si eliges un día, se busca en todos los partes, también fuera del período.</p>
          </div>
          <Badge className="shrink-0"><Lock size={13} strokeWidth={TRAZO} />Solo lectura</Badge>
        </div>
        <div className="no-imprimir grid gap-3 lg:grid-cols-[auto_200px_1fr] lg:items-end">
          <Field etiqueta="Un día en particular" htmlFor="ll-fecha">
            <div className="flex items-center gap-1">
              <IconButton etiqueta="Día anterior" onClick={() => mover(-1)}><ChevronLeft size={20} strokeWidth={TRAZO} /></IconButton>
              <FechaInput id="ll-fecha" value={L.fecha} onChange={(v) => { if (v !== L.fecha) set({ fecha: v }); }} className="min-w-0 flex-1 lg:w-[170px]" />
              <IconButton etiqueta="Día siguiente" onClick={() => mover(1)} disabled={!!L.fecha && L.fecha >= hoy}><ChevronRight size={20} strokeWidth={TRAZO} /></IconButton>
              <Button variante="secundario" tam="sm" className="h-11 shrink-0" onClick={() => set({ fecha: hoy })}>Hoy</Button>
            </div>
          </Field>
          <Field etiqueta="Buscar" htmlFor="ll-q" className="lg:order-last lg:col-span-full">
            <Buscador id="ll-q" value={L.q} onChange={(v) => set({ q: v })} placeholder="Código, acto, hora, dirección, clave o nombre" etiqueta="Buscar partes" />
          </Field>
          <Field etiqueta="Ordenar por" htmlFor="ll-orden">
            <Select id="ll-orden" value={op.parOrden} onChange={(e) => setOp({ parOrden: e.target.value as OrdenPartes })}><option value="recientes">Más recientes</option><option value="horas">Más horas hombre</option><option value="asistentes">Más asistentes</option></Select>
          </Field>
          <Button variante="fantasma" className="justify-self-start" disabled={!L.fecha && !L.q} onClick={() => set({ fecha: '', q: '' })} icono={<RotateCcw size={17} strokeWidth={TRAZO} />}>Limpiar</Button>
        </div>
       </Tramo>

      {!partes.length ? (
        <Tramo><EmptyState tipo="partes" titulo={L.fecha && !q ? 'Sin partes ese día' : q ? 'Ningún parte coincide con la búsqueda' : 'No hay partes en este período'}
          texto={L.fecha && !q ? `No hay partes registrados el ${fFecha(L.fecha)}. Prueba con otra fecha.` : L.fecha ? 'Prueba con otra fecha o cambia la búsqueda.' : 'Se buscó solo en el período y con los filtros de arriba.'}
          accion={!L.fecha && (f.desde || f.hasta) ? <Button onClick={() => setF(aplicarRapido(f, 'todo', hoy))}>Buscar en todo el historial</Button> : undefined} /></Tramo>
      ) : (
        <Tramo>
          <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="min-w-0 flex-1 basis-[240px] text-[13px] text-tinta2" role="status">
              {plural(partes.length, 'parte', 'partes')}{L.fecha ? ` el ${fFecha(L.fecha)}` : ''}{partes.length > lim ? `; se muestran los ${fNum(lim)} ${op.parOrden === 'horas' ? 'con más horas' : op.parOrden === 'asistentes' ? 'con más asistentes' : 'más recientes'}` : ''}.
              {op.parOrden === 'horas' && !L.fecha && !q && horas.length > 10 && ` Los ${conc.top} con más horas concentran el ${nf(conc.pctTop, 0)} % del total del período.`}
            </p>
            <Button variante="secundario" tam="sm" className="no-imprimir max-lg:h-11" onClick={csv} icono={<Download size={16} strokeWidth={TRAZO} />}>Descargar para Excel</Button>
          </div>
          <ul>{visibles.map((p) => <FilaLlamado key={p.id + (L.fecha ? 'a' : 'c')} p={p} conHoras={op.parOrden === 'horas'} abiertoInicial={!!L.fecha || partes.length <= 3} onCopiar={copiar} onFicha={verFicha} onPdf={verPdf} />)}</ul>
        </Tramo>
      )}
      </Hoja>

      {paneles}
      <Sheet abierto={manual != null} onCerrar={() => setManual(null)} titulo="Copia la lista" descripcion="El navegador no permitió copiar automáticamente. Selecciona el texto y cópialo.">
        <Field etiqueta="Lista de asistentes" htmlFor="ll-manual"><Textarea id="ll-manual" readOnly rows={12} value={manual ?? ''} onFocus={(e) => e.currentTarget.select()} /></Field>
      </Sheet>
    </>
  );
}
