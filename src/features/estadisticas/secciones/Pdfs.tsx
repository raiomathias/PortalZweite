import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { BedDouble, ClipboardList, Download, FileArchive, FileStack, FileText, IdCard, Package, PackageX, Plus, Truck, Users, X } from 'lucide-react';
import * as api from '@/api';
import { useSesion } from '@/auth/sesion';
import { Aviso, Badge, Barra, Button, Card, Field, IconButton, Input, Select, Sheet, Switch, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { fFecha } from '@/lib/fechas';
import { fNum, plural } from '@/lib/formato';
import { opcionesPersona, nombre as nombreDe } from '@/lib/estadisticas';
import { fechaHoyTexto } from '@/lib/pdf/informe';
import type { ModoMasivo, ProgresoMasivo } from '@/lib/pdf/partesMasivo';
import { Seccion } from '../Bloques';
import { useEstadisticas } from '../contexto';
import { descargarBlob } from '../Informe';

const I = { size: 20, strokeWidth: TRAZO };
type Id = 'ficha' | 'nomina' | 'libro-guardias' | 'resumen-guardias' | 'libro-partes' | 'maquinas' | 'inventario' | 'no-operativo';
interface Def { id: Id; titulo: string; texto: string; icono: ReactNode; firmas: string[]; usaPeriodo: boolean; requiere?: 'emergencias' }
const FIRMAS = ['Ayudante', 'Capitán'], FIRMAS_INV = ['Teniente de Máquinas', 'Capitán'];
const GRUPOS: Array<{ titulo: string; items: Def[] }> = [
  { titulo: 'Personal', items: [
    { id: 'ficha', titulo: 'Ficha de voluntario', texto: 'Asistencias por acto y máquina, guardias, cumplimiento y detalle de los actos a los que asistió una persona.', icono: <IdCard {...I} />, firmas: FIRMAS, usaPeriodo: true },
    { id: 'nomina', titulo: 'Nómina de asistencia', texto: 'Todo el personal por categoría con asistencias, porcentaje, guardias y fallas. Incluye a quienes no participaron. Útil para premios y calificaciones.', icono: <Users {...I} />, firmas: FIRMAS, usaPeriodo: true },
  ] },
  { titulo: 'Guardias', items: [
    { id: 'libro-guardias', titulo: 'Libro de guardias', texto: 'Cada guardia del período con jefe, conductor, personal de turno y novedades (justificados, fallas y apoyos).', icono: <BedDouble {...I} />, firmas: FIRMAS, usaPeriodo: true },
    { id: 'resumen-guardias', titulo: 'Resumen de guardias por voluntario', texto: 'Guardias diurnas y nocturnas, turnos como jefe o conductor, justificados, fallas y porcentaje de cumplimiento.', icono: <ClipboardList {...I} />, firmas: FIRMAS, usaPeriodo: true },
  ] },
  { titulo: 'Partes y máquinas', items: [
    { id: 'libro-partes', titulo: 'Libro de partes', texto: 'Todos los partes del período en orden cronológico: fecha, horario, acto, dirección, máquinas y asistentes. Con el menú «Emergencias», también el mando de compañía.', icono: <FileText {...I} />, firmas: FIRMAS, usaPeriodo: true },
    { id: 'maquinas', titulo: 'Movimiento de máquinas y kilometraje', texto: 'Salidas, kilómetros recorridos y uso de bomba por máquina, salidas por conductor y detalle de cada salida.', icono: <Truck {...I} />, firmas: FIRMAS, usaPeriodo: true, requiere: 'emergencias' },
  ] },
  { titulo: 'Inventario', items: [
    { id: 'inventario', titulo: 'Inventario por carro', texto: 'Material menor por máquina y compartimento, con estado y condición, y una columna para marcar la revisión física.', icono: <Package {...I} />, firmas: FIRMAS_INV, usaPeriodo: false },
    { id: 'no-operativo', titulo: 'Material no operativo y cargas', texto: 'Material fuera de servicio o en mantención, y equipos con intervención de carga vencida o por vencer.', icono: <PackageX {...I} />, firmas: FIRMAS_INV, usaPeriodo: false },
  ] },
];

/** Subsección «PDFs»: informes con la hoja oficial de la Compañía y generación en masa de partes. */
export default function Pdfs() {
  const { F, f, hoy } = useEstadisticas();
  const { puedeMenuAdmin } = useSesion();
  const [abierto, setAbierto] = useState<Def | null>(null);
  const periodo = useMemo(() => {
    const fs = [...F.partes, ...F.guardias].map((x) => x.f).filter(Boolean).sort();
    return { desde: f.desde || fs[0] || hoy, hasta: f.hasta || hoy };
  }, [F, f, hoy]);
  return (
    <Seccion conTotales={false}>
      <Card className="flex flex-col gap-1.5">
        <h3 className="titulo text-[18px]">Informes en PDF</h3>
        <p className="text-[13px] text-tinta2">Con el formato oficial de la Compañía (membrete, pie y firmas). Los de personal, guardias y partes usan el período y los filtros activos; los de inventario muestran la situación de hoy.</p>
        <Badge tono="pri" className="mt-1 self-start">Período: {fFecha(periodo.desde)} al {fFecha(periodo.hasta)}</Badge>
      </Card>
      {GRUPOS.map((g) => (
        <section key={g.titulo} className="flex flex-col gap-2" aria-label={g.titulo}>
          <div className="eyebrow mx-0.5">{g.titulo}</div>
          <div className="grid gap-3 md:grid-cols-2">
            {g.items.map((it) => {
              const bloqueado = it.requiere && !puedeMenuAdmin(it.requiere);
              return (
                <Card key={it.id} className="flex flex-col gap-2.5">
                  <div className="flex items-start gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-pri-soft text-pri-ink">{it.icono}</span>
                    <div className="min-w-0 flex-1"><h4 className="titulo text-[17px] font-semibold">{it.titulo}</h4><p className="text-[12.5px] text-tinta2">{it.texto}</p></div>
                  </div>
                  {bloqueado
                    ? <p className="text-[12.5px] text-tinta3">Requiere acceso al menú «Emergencias» del panel, porque usa el kilometraje y los conductores de cada parte.</p>
                    : <Button variante="secundario" className="self-start" icono={<Download size={18} strokeWidth={TRAZO} />} onClick={() => setAbierto(it)}>Generar PDF</Button>}
                </Card>
              );
            })}
            {g.titulo === 'Partes y máquinas' && <PartesMasivo desde={periodo.desde} hasta={periodo.hasta} />}
          </div>
        </section>
      ))}
      <DialogoPdf def={abierto} periodo={periodo} onCerrar={() => setAbierto(null)} />
    </Seccion>
  );
}

function DialogoPdf({ def, periodo, onCerrar }: { def: Def | null; periodo: { desde: string; hasta: string }; onCerrar: () => void }) {
  const { F, f, datos, op, hoy } = useEstadisticas();
  const { datos: sesion, puedeMenuAdmin } = useSesion();
  const qc = useQueryClient();
  const toast = useToast();
  const personas = useMemo(() => opcionesPersona(datos), [datos]);
  const maquinas = sesion?.maquinas?.length ? sesion.maquinas : ['B-2', 'HX-2', 'H-2'];
  const [persona, setPersona] = useState('');
  const [maquina, setMaquina] = useState('todas');
  const [fechaTexto, setFechaTexto] = useState('');
  const [titulo, setTitulo] = useState('');
  const [firmas, setFirmas] = useState<string[]>([]);
  const [conRentado, setConRentado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generando, setGenerando] = useState(false);
  const ultimo = useRef<Id | null>(null);
  if (def && ultimo.current !== def.id) {
    ultimo.current = def.id;
    setPersona(op.persona || ''); setMaquina('todas'); setFechaTexto(fechaHoyTexto()); setTitulo(''); setFirmas(def.firmas); setConRentado(!!f.rentado); setError(null);
  }
  if (!def && ultimo.current) ultimo.current = null;

  const partesAdmin = async () => {
    const pruebas = f.pruebas === 'pruebas' ? 'pruebas' : f.pruebas === 'todas' ? 'todas' : 'reales';
    const l = await qc.fetchQuery({ queryKey: ['pdf-partes-admin', periodo.desde, periodo.hasta, pruebas], queryFn: () => api.pdAdminEmergencias({ desde: periodo.desde, hasta: periodo.hasta, pruebas }), staleTime: 60_000 });
    const ids = new Set(F.partes.map((p) => p.id));
    return l.filter((p) => ids.has(p.id));
  };

  const generar = async () => {
    if (!def) return;
    if (def.id === 'ficha' && !persona) { setError('Elige a la persona.'); return; }
    if (def.usaPeriodo && def.id !== 'ficha' && def.id !== 'nomina' && !(def.id.includes('guardias') ? F.guardias.length : F.partes.length)) {
      setError('No hay ' + (def.id.includes('guardias') ? 'guardias' : 'partes') + ' con el período y los filtros actuales.'); return;
    }
    setError(null); setGenerando(true);
    try {
      const [{ cargarLibs }, R] = await Promise.all([import('@/lib/pdf/hoja'), import('@/lib/pdf/reportes')]);
      const libs = await cargarLibs();
      const o = { ...periodo, fechaTexto: fechaTexto.trim() || fechaHoyTexto(), titulo, firmas };
      const inv = sesion?.inventario ?? [];
      const maqs = maquina === 'todas' ? maquinas : [maquina];
      let doc, base: string, conPeriodo = def.usaPeriodo;
      switch (def.id) {
        case 'ficha': doc = R.pdfFichaVoluntario(libs, datos, F, persona, o); base = 'Ficha ' + nombreDe(datos, persona); break;
        case 'nomina': doc = R.pdfNominaAsistencia(libs, datos, F, o); base = 'Nomina de Asistencia'; break;
        case 'libro-guardias': doc = R.pdfLibroGuardias(libs, datos, F, o); base = 'Libro de Guardias'; break;
        case 'resumen-guardias': doc = R.pdfResumenGuardias(libs, datos, F, o); base = 'Resumen de Guardias'; break;
        case 'libro-partes': {
          const extra = puedeMenuAdmin('emergencias') ? new Map((await partesAdmin()).map((p) => [p.id, { mando: p.mando_compania, ciudad: p.ciudad }])) : null;
          doc = R.pdfLibroPartes(libs, datos, F, extra, o); base = 'Libro de Partes'; break;
        }
        case 'maquinas': {
          const pa = await partesAdmin();
          if (!pa.length) throw new Error('No hay partes con el período y los filtros actuales.');
          doc = R.pdfMovimientoMaquinas(libs, datos, pa, { ...o, conRentado }); base = 'Movimiento de Maquinas'; break;
        }
        case 'inventario': doc = R.pdfInventarioCarro(libs, inv, maqs, { ...o, hoy }); base = 'Inventario ' + (maqs.length === 1 ? maqs[0] : 'Material Menor'); conPeriodo = false; break;
        default: doc = R.pdfMaterialNoOperativo(libs, inv, { ...o, hoy }); base = 'Material No Operativo'; conPeriodo = false;
      }
      descargarBlob(doc.output('blob'), conPeriodo ? R.nombreArchivo(base, periodo.desde, periodo.hasta) : R.nombreArchivo(base, hoy));
      toast.ok('PDF generado. Revisa tus descargas.');
      onCerrar();
    } catch (e) {
      console.error(e);
      setError('No se pudo generar el PDF: ' + (e instanceof Error ? e.message : String(e)));
    } finally { setGenerando(false); }
  };

  return (
    <Sheet abierto={!!def} onCerrar={onCerrar} titulo={def?.titulo ?? ''}
      descripcion={def?.usaPeriodo ? `Período ${fFecha(periodo.desde)} al ${fFecha(periodo.hasta)}, con los filtros activos.` : `Situación del inventario al ${fFecha(hoy)}.`}
      pie={<><Button variante="secundario" onClick={onCerrar} disabled={generando}>Cancelar</Button><Button onClick={generar} cargando={generando} icono={<Download size={18} strokeWidth={TRAZO} />}>{generando ? 'Generando' : 'Generar y descargar'}</Button></>}>
      {def?.id === 'ficha' && (
        <Field etiqueta="Persona" htmlFor="pdf-persona" error={error === 'Elige a la persona.' ? error : null}>
          <Select id="pdf-persona" value={persona} onChange={(e) => setPersona(e.target.value)} invalido={error === 'Elige a la persona.'}>
            <option value="">— Elige una persona —</option>
            {personas.map(([c, t]) => <option key={c} value={c}>{t}</option>)}
          </Select>
        </Field>
      )}
      {def?.id === 'inventario' && (
        <Field etiqueta="Máquina" htmlFor="pdf-maquina">
          <Select id="pdf-maquina" value={maquina} onChange={(e) => setMaquina(e.target.value)}>
            <option value="todas">Todas las máquinas</option>
            {maquinas.map((m) => <option key={m} value={m}>{m}</option>)}
          </Select>
        </Field>
      )}
      {def?.id === 'maquinas' && datos.rentados.size > 0 && (
        <div className="flex min-h-[52px] items-center gap-3 rounded-[14px] border border-linea px-3.5 py-2">
          <div className="min-w-0 flex-1"><b className="block font-medium">Incluir conductor rentado</b><span className="text-[12.5px] text-tinta2">En la tabla «Salidas por conductor». El resumen y el detalle por máquina siempre cuentan todas las salidas.</span></div>
          <Switch activo={conRentado} onCambio={setConRentado} etiqueta="Incluir conductor rentado" />
        </div>
      )}
      <Field etiqueta="Fecha que aparece en el informe" htmlFor="pdf-fecha"><Input id="pdf-fecha" value={fechaTexto} onChange={(e) => setFechaTexto(e.target.value)} /></Field>
      <Field etiqueta="Título" htmlFor="pdf-titulo" opcional ayuda="Déjalo vacío para usar el automático."><Input id="pdf-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} /></Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-[13px] font-semibold text-tinta2">Firmas al final <span className="font-normal text-tinta3">(hasta 3; quítalas todas para no incluir firmas)</span></legend>
        {firmas.map((fi, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input aria-label={`Firma ${i + 1}`} value={fi} onChange={(e) => setFirmas((l) => l.map((x, j) => (j === i ? e.target.value : x)))} placeholder="Cargo" />
            <IconButton etiqueta={`Quitar la firma ${i + 1}`} onClick={() => setFirmas((l) => l.filter((_, j) => j !== i))}><X {...I} /></IconButton>
          </div>
        ))}
        {firmas.length < 3 && <Button variante="fantasma" tam="sm" className="self-start" icono={<Plus size={16} strokeWidth={TRAZO} />} onClick={() => setFirmas((l) => [...l, ''])}>Agregar firma</Button>}
      </fieldset>
      {error && error !== 'Elige a la persona.' && <Aviso tono="peligro">{error}</Aviso>}
    </Sheet>
  );
}

/** Generación en masa de los PDF oficiales de los partes del período y filtros activos. */
function PartesMasivo({ desde, hasta }: { desde: string; hasta: string }) {
  const { F } = useEstadisticas();
  const toast = useToast();
  const confirmar = useConfirmar();
  const [modo, setModo] = useState<ModoMasivo | null>(null);
  const [prog, setProg] = useState<ProgresoMasivo | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const partes = useMemo(() => F.partes.slice().sort((a, b) => a.f.localeCompare(b.f) || String(a.hi).localeCompare(String(b.hi))).map((p) => ({ id: p.id, codigo: p.c })), [F]);

  const generar = async (m: ModoMasivo) => {
    if (!partes.length) return;
    if (partes.length > 60 && !(await confirmar({ titulo: `¿Generar ${fNum(partes.length)} partes?`, texto: `Puede tardar algunos minutos${m === 'zip' ? ` y el ZIP pesará cerca de ${fNum(Math.ceil(partes.length * 0.75))} MB` : ''}. Mantén esta pestaña abierta mientras se genera; puedes cancelar en cualquier momento.`, accion: 'Generar' }))) return;
    const c = new AbortController(); ctrl.current = c;
    setModo(m); setProg({ hechos: 0, total: partes.length, fallidos: [] });
    try {
      const { generarPartesMasivo, nombreArchivoMasivo } = await import('@/lib/pdf/partesMasivo');
      const r = await generarPartesMasivo(partes, m, setProg, c.signal);
      descargarBlob(r.blob, nombreArchivoMasivo(m, desde, hasta));
      if (r.fallidos.length) toast.error(`Se generaron ${r.incluidos} partes. No se pudieron incluir: ${r.fallidos.map((x) => x.codigo).join(', ')}.`);
      else toast.ok(`${plural(r.incluidos, 'parte generado', 'partes generados')}. Revisa tus descargas.`);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') toast.info('Generación cancelada.');
      else toast.error('No se pudieron generar los PDF: ' + (e instanceof Error ? e.message : String(e)));
    } finally { setModo(null); setProg(null); ctrl.current = null; }
  };

  return (
    <Card className="flex flex-col gap-2.5 md:col-span-2">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-pri-soft text-pri-ink"><FileStack {...I} /></span>
        <div className="min-w-0 flex-1">
          <h4 className="titulo text-[17px] font-semibold">Partes de emergencia en masa</h4>
          <p className="text-[12.5px] text-tinta2">El PDF oficial de cada parte del período y filtros activos ({plural(partes.length, 'parte', 'partes')}). Elige un ZIP con un archivo por parte o un solo PDF con todos, cómodo para imprimir.</p>
        </div>
      </div>
      {prog ? (
        <div className="flex flex-col gap-2" role="status" aria-live="polite">
          <div className="flex items-center gap-2 text-[13px]"><span className="flex-1">{prog.hechos < prog.total ? `Preparando partes: ${fNum(prog.hechos)} de ${fNum(prog.total)}` : modo === 'zip' ? 'Armando el ZIP…' : 'Armando el PDF…'}</span>
            {prog.fallidos.length > 0 && <Badge tono="aviso">{prog.fallidos.length} con error</Badge>}</div>
          <Barra pct={(prog.hechos / Math.max(prog.total, 1)) * 100} alto={8} />
          <Button variante="secundario" tam="sm" className="self-start" onClick={() => ctrl.current?.abort()}>Cancelar</Button>
        </div>
      ) : partes.length ? (
        <div className="flex flex-wrap gap-2">
          <Button variante="secundario" icono={<FileArchive size={18} strokeWidth={TRAZO} />} onClick={() => generar('zip')}>ZIP: un PDF por parte</Button>
          <Button variante="secundario" icono={<FileText size={18} strokeWidth={TRAZO} />} onClick={() => generar('unico')}>Un solo PDF con todos</Button>
        </div>
      ) : <p className="text-[12.5px] text-tinta3">No hay partes con el período y los filtros actuales.</p>}
    </Card>
  );
}
