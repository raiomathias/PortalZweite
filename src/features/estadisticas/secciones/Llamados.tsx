import { useId, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Copy, Download, FileText, Lock, RotateCcw } from 'lucide-react';
import { useDirectorio } from '@/auth/sesion';
import { Avatar, Badge, Buscador, Button, Chip, EmptyState, FechaInput, Field, IconButton, MarcaCuartel, Select, Sheet, Textarea, TRAZO, useToast } from '@/components/ui';
import { fFecha, sumarDias } from '@/lib/fechas';
import { cn, descargarCSV, fNum, nombreCorto, plural } from '@/lib/formato';
import { useRetardo } from '@/lib/hooks';
import { CAT_ORD, CATS, llAsistentes, llCsv, llLimite, llPartes, llTextoLista, type AsistenteLlamado, type ParteStats } from '@/lib/estadisticas';
import { useEstadisticas } from '../contexto';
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
function FilaLlamado({ p, abiertoInicial, onCopiar, onFicha, onPdf }: { p: ParteStats; abiertoInicial: boolean; onCopiar: (p: ParteStats) => void; onFicha: (id: number) => void; onPdf: (id: number) => void }) {
  const { datos } = useEstadisticas();
  const lista = useMemo(() => llAsistentes(datos, p), [datos, p]);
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
          <span className="shrink-0 text-right leading-tight"><b className="titulo block text-[20px] tabular-nums">{fNum(p.na)}</b><span className="text-[12px] font-normal text-tinta2">{p.na === 1 ? 'asistente' : 'asistentes'}</span></span>
          <ChevronDown size={18} strokeWidth={TRAZO} aria-hidden className={cn('shrink-0 text-tinta2 transition-transform', abierto && 'rotate-180')} />
        </button>
      </h3>
      <div id={id} hidden={!abierto} className="pb-5">
        {abierto && (
          <div className="flex flex-col gap-3">
            <Asistentes lista={lista} />
            <div className="no-imprimir mt-1 flex flex-wrap gap-1.5">
              {lista.length > 0 && <Button variante="secundario" tam="sm" className={accion} onClick={() => onCopiar(p)} icono={<Copy {...I} />}>Copiar lista</Button>}
              {lista.length > 0 && <Button variante="secundario" tam="sm" className={accion} onClick={csv} icono={<Download {...I} />}>CSV</Button>}
              <Button variante="secundario" tam="sm" className={accion} onClick={() => onFicha(p.id)} icono={<ClipboardList {...I} />}>Ficha completa</Button>
              <Button variante="secundario" tam="sm" className={accion} onClick={() => onPdf(p.id)} icono={<FileText {...I} />}>PDF</Button>
            </div>
          </div>
        )}
      </div>
    </li>
  );
}

/** Asistencia por llamado, de solo lectura: se elige la fecha y se ve quiénes asistieron a cada parte. */
export default function Llamados() {
  const { datos, f, hoy, op, setOp, setF } = useEstadisticas();
  const toast = useToast();
  const L = op.llamado;
  const q = useRetardo(L.q, 200);
  const [verFicha, paneles, verPdf] = useVerParte();
  const [manual, setManual] = useState<string | null>(null);
  const busqueda = useMemo(() => ({ fecha: L.fecha, q }), [L.fecha, q]);
  const partes = useMemo(() => llPartes(datos, busqueda, f.pruebas), [datos, busqueda, f.pruebas]);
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
            <p className="text-[13px] text-tinta2">Elige la fecha que informa la Central para ver quiénes asistieron.</p>
          </div>
          <Badge className="shrink-0"><Lock size={13} strokeWidth={TRAZO} />Solo lectura</Badge>
        </div>
        <div className="no-imprimir grid gap-3 lg:grid-cols-[auto_170px_1fr] lg:items-end">
          <Field etiqueta="Fecha del llamado" htmlFor="ll-fecha">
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
          <Field etiqueta="Partes" htmlFor="ll-partes">
            <Select id="ll-partes" value={f.pruebas} onChange={(e) => setF({ ...f, pruebas: e.target.value as typeof f.pruebas })}><option value="reales">Solo reales</option><option value="pruebas">De prueba</option><option value="todas">Todos</option></Select>
          </Field>
          <Button variante="fantasma" className="justify-self-start" disabled={!L.fecha && !L.q} onClick={() => set({ fecha: '', q: '' })} icono={<RotateCcw size={17} strokeWidth={TRAZO} />}>Limpiar</Button>
        </div>
       </Tramo>

      {!partes.length ? (
        <Tramo><EmptyState tipo="partes" titulo={L.fecha && !q ? 'Sin llamados ese día' : 'No hay partes con esa fecha o búsqueda'}
          texto={L.fecha && !q ? `No hay partes registrados el ${fFecha(L.fecha)}. Prueba con otra fecha.` : 'Prueba con otra fecha o cambia la búsqueda.'} /></Tramo>
      ) : (
        <Tramo>
          <p className="mb-1 text-[13px] text-tinta2" role="status">
            {plural(partes.length, 'parte', 'partes')}{L.fecha ? ` el ${fFecha(L.fecha)}` : ''}{partes.length > lim ? ` · se muestran los ${fNum(lim)} más recientes; elige una fecha para acotar` : ''}.
          </p>
          <ul>{visibles.map((p) => <FilaLlamado key={p.id + (L.fecha ? 'a' : 'c')} p={p} abiertoInicial={!!L.fecha || partes.length <= 3} onCopiar={copiar} onFicha={verFicha} onPdf={verPdf} />)}</ul>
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
