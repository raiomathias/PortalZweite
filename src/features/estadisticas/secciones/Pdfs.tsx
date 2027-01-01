import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, FileArchive, FileText } from 'lucide-react';
import * as api from '@/api';
import { useSesion } from '@/auth/sesion';
import { Aviso, Badge, Barra, Button, Field, Input, Select, Sheet, Switch, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { fFecha } from '@/lib/fechas';
import { fNum, plural } from '@/lib/formato';
import { FILTROS_INICIALES, filtrar, opcionesPersona, nombre as nombreDe, type Filtros } from '@/lib/estadisticas';
import { hastaHoy } from '@/lib/estadisticasVistas';
import { fechasPeriodo, periodoDe, textoPeriodo } from '@/lib/informe/definicion';
import { rangoEfectivo } from '@/lib/fichaPersona';
import { fechaHoyTexto, fechasInforme, partesInforme } from '@/lib/pdf/informe';
import type { ModoMasivo, ProgresoMasivo } from '@/lib/pdf/partesMasivo';
import { memoria, ProveedorEstadisticas, useEstadisticas } from '../contexto';
import { BarraPeriodo } from '../Filtros';
import { descargarBlob, DialogoInforme } from '../Informe';
import { CampoFirmas, Hoja } from '../piezas';

type Id = 'ficha' | 'nomina' | 'libro-guardias' | 'resumen-guardias' | 'libro-partes' | 'maquinas' | 'inventario' | 'no-operativo';
interface Def { id: Id; titulo: string; texto: string; firmas: string[]; usaPeriodo: boolean; requiere?: 'emergencias' }
const FIRMAS = ['Ayudante', 'Capitán'], FIRMAS_INV = ['Teniente de Máquinas', 'Capitán'];
const GRUPOS: Array<{ titulo: string; items: Def[] }> = [
  { titulo: 'Personal', items: [
    { id: 'ficha', titulo: 'Ficha de voluntario', texto: 'Asistencias por acto y máquina, guardias, cumplimiento, horas hombre por mes y detalle de los actos a los que asistió una persona.', firmas: FIRMAS, usaPeriodo: true },
    { id: 'nomina', titulo: 'Nómina de asistencia', texto: 'Todo el personal por categoría con asistencias, porcentaje, guardias y fallas. Incluye a quienes no participaron. Útil para premios y calificaciones.', firmas: FIRMAS, usaPeriodo: true },
  ] },
  { titulo: 'Guardias', items: [
    { id: 'libro-guardias', titulo: 'Libro de guardias', texto: 'Cada guardia del período con jefe, conductor, personal de turno y novedades (justificados, fallas y apoyos).', firmas: FIRMAS, usaPeriodo: true },
    { id: 'resumen-guardias', titulo: 'Resumen de guardias por voluntario', texto: 'Guardias diurnas y nocturnas, turnos como jefe o conductor, justificados, fallas y porcentaje de cumplimiento.', firmas: FIRMAS, usaPeriodo: true },
  ] },
  { titulo: 'Partes y máquinas', items: [
    { id: 'libro-partes', titulo: 'Libro de partes', texto: 'Todos los partes del período en orden cronológico: fecha, horario, acto, dirección, máquinas y asistentes. Con el menú «Emergencias», también el mando de compañía.', firmas: FIRMAS, usaPeriodo: true },
    { id: 'maquinas', titulo: 'Movimiento de máquinas y kilometraje', texto: 'Salidas, kilómetros recorridos y uso de bomba por máquina, salidas por conductor y detalle de cada salida.', firmas: FIRMAS, usaPeriodo: true, requiere: 'emergencias' },
  ] },
  { titulo: 'Inventario', items: [
    { id: 'inventario', titulo: 'Inventario por carro', texto: 'Material menor por máquina y compartimento, con estado y condición, y una columna para marcar la revisión física.', firmas: FIRMAS_INV, usaPeriodo: false },
    { id: 'no-operativo', titulo: 'Material no operativo y cargas', texto: 'Material fuera de servicio o en mantención, y equipos con intervención de carga vencida o por vencer.', firmas: FIRMAS_INV, usaPeriodo: false },
  ] },
];

/**
 * Informes en PDF con el formato oficial: primero el de Ayudantía, que se entrega cada mes. Tienen sus propias fechas
 * (parten en el mes anterior) para no depender de lo que se esté mirando en las demás vistas.
 */
export default function Pdfs() {
  const v = useEstadisticas(), { datos, hoy } = v;
  const [f, setFiltros] = useState<Filtros>(() => memoria.informes ?? { ...FILTROS_INICIALES, ...fechasPeriodo({ k: 'mes-anterior' }, hoy) });
  const propio = useMemo(() => ({ ...v, f, F: filtrar(datos, f), ctx: { datos, f: hastaHoy(datos, f, hoy), hoy }, setF: (n: Filtros) => { memoria.informes = n; setFiltros(n); } }), [v, f, datos, hoy]);
  return <ProveedorEstadisticas value={propio}><BarraPeriodo ambito="estos informes, salvo el de Ayudantía, que lleva siempre todos los partes reales" /><Lista /></ProveedorEstadisticas>;
}

function Lista() {
  const { F, f, ctx, datos, hoy } = useEstadisticas();
  const { puedeMenuAdmin } = useSesion();
  const [abierto, setAbierto] = useState<Def | null>(null), [ayudantia, setAyudantia] = useState(false);
  const periodo = useMemo(() => rangoEfectivo(F, f, hoy), [F, f, hoy]);
  const deAyudantia = useMemo(() => { const r = fechasInforme(datos.partes, ctx.f, hoy); return partesInforme(datos.partes, r.desde, r.hasta).length; }, [datos, ctx.f, hoy]);
  return (
    <Hoja>
      <section aria-label="Informe de Ayudantía" className="flex flex-wrap items-center gap-x-6 gap-y-3 py-5">
        <div className="min-w-[min(100%,300px)] flex-1"><h3 className="titulo text-[20px] leading-tight">Informe de Ayudantía · {textoPeriodo(periodoDe(f, hoy))}</h3><p className="mt-1 max-w-[62ch] text-[14px] text-tinta2">El que se entrega cada mes: {plural(deAyudantia, 'parte real', 'partes reales')} del período.</p></div>
        <Button className="max-sm:w-full" icono={<Download size={18} strokeWidth={TRAZO} />} onClick={() => setAyudantia(true)}>Generar PDF</Button>
      </section>
      {GRUPOS.map((g) => (
        <section key={g.titulo} aria-label={g.titulo} className="border-t border-linea py-5 @[760px]:grid @[760px]:grid-cols-[170px_minmax(0,1fr)] @[760px]:gap-x-8">
          <div className="mb-1 @[760px]:pt-2.5"><h3 className="titulo text-[18px] leading-tight">{g.titulo}</h3>{g.titulo === 'Inventario' && <p className="text-[12.5px] text-tinta2">Muestra la situación de hoy, sin importar las fechas.</p>}</div>
          <ul>
            {g.items.map((it) => {
              const bloqueado = it.requiere && !puedeMenuAdmin(it.requiere);
              return (
                <li key={it.id} className="border-t border-linea/70 py-3 first:border-t-0 @[560px]:flex @[560px]:items-center @[560px]:gap-6">
                  <div className="min-w-0 flex-1"><h4 className="text-[15px] font-semibold">{it.titulo}</h4><p className="text-[13px] text-tinta2">{bloqueado ? 'Requiere acceso al menú «Emergencias» del panel, porque usa el kilometraje y los conductores de cada parte.' : it.texto}</p></div>
                  {!bloqueado && <Button variante="secundario" tam="sm" className="mt-2 shrink-0 max-lg:h-11 @[560px]:mt-0" icono={<Download size={16} strokeWidth={TRAZO} />} onClick={() => setAbierto(it)}>Generar PDF</Button>}
                </li>
              );
            })}
            {g.titulo === 'Partes y máquinas' && <PartesMasivo desde={periodo.desde} hasta={periodo.hasta} />}
          </ul>
        </section>
      ))}
      <DialogoInforme abierto={ayudantia} onCerrar={() => setAyudantia(false)} />
      <DialogoPdf def={abierto} periodo={periodo} onCerrar={() => setAbierto(null)} />
    </Hoja>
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
      <CampoFirmas valor={firmas} onCambio={setFirmas} />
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
    <li className="flex flex-col gap-2.5 border-t border-linea/70 py-3">
      <div>
        <h4 className="text-[15px] font-semibold">Partes de emergencia en masa</h4>
        <p className="text-[13px] text-tinta2">El PDF oficial de cada parte del período y filtros activos ({plural(partes.length, 'parte', 'partes')}): un ZIP con un archivo por parte o un solo PDF con todos, cómodo para imprimir.</p>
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
          <Button variante="secundario" tam="sm" className="max-lg:h-11" icono={<FileArchive size={16} strokeWidth={TRAZO} />} onClick={() => generar('zip')}>ZIP: un PDF por parte</Button>
          <Button variante="secundario" tam="sm" className="max-lg:h-11" icono={<FileText size={16} strokeWidth={TRAZO} />} onClick={() => generar('unico')}>Un solo PDF con todos</Button>
        </div>
      ) : <p className="text-[13px] text-tinta2">No hay partes con el período y los filtros actuales.</p>}
    </li>
  );
}
