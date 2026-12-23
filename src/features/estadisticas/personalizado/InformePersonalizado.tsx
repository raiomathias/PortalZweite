import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, Download, FileSpreadsheet, FolderOpen, Plus, RotateCcw, X } from 'lucide-react';
import { Aviso, Button, Field, IconButton, Input, Segmented, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { cn } from '@/lib/formato';
import { esRelativo, MAX_BLOQUES, MAX_TITULO, textoFiltros } from '@/lib/informe/definicion';
import { fechaHoyTexto } from '@/lib/pdf/informe';
import { useEstadisticas } from '../contexto';
import { descargarBlob } from '../Informe';
import { BASE_ESTADISTICAS } from '../Navegacion';
import { CampoFirmas } from '../piezas';
import { Bloques } from './Bloques';
import { CampoFiltro, CampoPeriodo, CLAVES_FILTRO, leerFiltro, Plegable, ponerFiltro } from './Campos';
import { Catalogo } from './Catalogo';
import { useInforme, type InformeEnCurso } from './estado';
import { archivoDe, excelDe, pdfDe } from './generar';
import { HojaPlantillas, ListaInicio, ListaPlantillas } from './Plantillas';
import { BotonAbrirPdf, muestraPdf, useAncho, VistaPantalla, VistaPdf } from './Vista';

type Paso = 'elegir' | 'armar' | 'ver';
const I = { size: 16, strokeWidth: TRAZO, 'aria-hidden': true };
/** Desde este ancho caben las tres columnas: elegir, armar y ver. */
const TRES = 1000;

function useDescargas(i: InformeEnCurso) {
  const { datos, hoy } = useEstadisticas(), toast = useToast(), [ocupado, setOcupado] = useState<'pdf' | 'xlsx' | null>(null);
  const bajar = async (t: 'pdf' | 'xlsx') => {
    setOcupado(t);
    try {
      const r = t === 'pdf' ? await pdfDe(i.def, datos, hoy) : await excelDe(i.def, datos, hoy);
      descargarBlob(r.blob, await archivoDe(r.informe, t)); toast.ok(t === 'pdf' ? 'PDF generado. Revisa tus descargas.' : 'Excel generado. Revisa tus descargas.');
    } catch (e) { console.error(e); toast.error(`No se pudo generar el ${t === 'pdf' ? 'PDF' : 'Excel'}. Intenta de nuevo.`); } finally { setOcupado(null); }
  };
  return { ocupado, bajar };
}
function Datos({ i }: { i: InformeEnCurso }) {
  const { datos } = useEstadisticas(), id = useId(), { def } = i, filtros = textoFiltros(def.filtros);
  return (
    <div className="flex flex-col gap-3">
      <Field etiqueta="Título del informe" htmlFor={id}><Input id={id} value={def.titulo} maxLength={MAX_TITULO} placeholder="Informe de Estadísticas" onChange={(e) => i.cambiar({ titulo: e.target.value })} /></Field>
      <CampoPeriodo etiqueta="Período" valor={def.periodo} onCambio={(p) => p && i.cambiar({ periodo: p })}
        ayuda={esRelativo(def.periodo) ? 'Se recalcula cada vez que abras la plantilla. Cada estadística puede tener otro.' : 'Fechas fijas: no cambian al repetir la plantilla. Cada estadística puede tener otro período.'} />
      <div className="border-b border-linea/70">
        <Plegable titulo="Filtros" detalle={filtros.join(' · ') || 'Solo partes reales'}>
          <div className="grid gap-3 @[430px]:grid-cols-2">{CLAVES_FILTRO.filter((k) => k !== 'rentado' || datos.rentados.size > 0).map((k) => <CampoFiltro key={k} k={k} valor={leerFiltro(def.filtros, k)} onCambio={(v) => i.cambiar({ filtros: ponerFiltro(def.filtros, k, v) })} />)}</div>
        </Plegable>
        <Plegable titulo="Fecha y firmas" detalle={def.firmas.filter((x) => x.trim()).join(', ') || 'Sin firmas'}>
          <Field etiqueta="Fecha que aparece en el informe" htmlFor={id + 'f'} opcional ayuda="Vacía: la fecha en que se genera."><Input id={id + 'f'} value={def.fecha} maxLength={80} placeholder={fechaHoyTexto()} onChange={(e) => i.cambiar({ fecha: e.target.value })} /></Field>
          <CampoFirmas valor={def.firmas} onCambio={(firmas) => i.cambiar({ firmas })} />
        </Plegable>
      </div>
    </div>
  );
}
function Armado({ i, alElegir }: { i: InformeEnCurso; alElegir?: () => void }) {
  const n = i.def.bloques.length;
  return (
    <div className="@container flex flex-col gap-5">
      {i.avisos.length > 0 && (
        <div className="flex items-start gap-1 rounded-xl bg-aviso-soft text-aviso"><Aviso tono="aviso" titulo="Se abrió con cambios" className="flex-1"><ul>{i.avisos.map((a) => <li key={a}>{a}</li>)}</ul></Aviso><IconButton etiqueta="Cerrar el aviso" className="text-aviso" onClick={() => i.setAvisos([])}><X size={17} strokeWidth={TRAZO} aria-hidden /></IconButton></div>
      )}
      <Datos i={i} />
      <section aria-label="Contenido">
        <div className="mb-1 flex items-center justify-between gap-2"><h3 className="titulo text-[18px] leading-tight">Contenido</h3><Button variante="fantasma" tam="sm" className="-mr-2 max-lg:h-11" disabled={i.lleno} icono={<Plus {...I} />} onClick={() => i.agregarTexto()}>Agregar texto</Button></div>
        {n || i.quitado ? <Bloques i={i} /> : (
          <div className="flex flex-col gap-4">
            <p className="text-[13.5px] text-tinta2">{alElegir ? 'Elige las estadísticas una a una' : 'Elige estadísticas en la lista de la izquierda'} o parte de uno de estos informes.</p>
            <ListaInicio i={i} />
            <ListaPlantillas i={i} breve />
          </div>
        )}
        {i.lleno && <p className="mt-2 text-[13px] text-aviso">Llegaste al máximo de {MAX_BLOQUES} elementos.</p>}
      </section>
    </div>
  );
}

/** Informe personalizado: se eligen estadísticas de cualquier sección, se ordenan y se descargan en PDF o Excel. */
export default function InformePersonalizado() {
  const i = useInforme(), d = useDescargas(i), confirmar = useConfirmar();
  const caja = useRef<HTMLDivElement>(null), ancho = useAncho(caja), tres = ancho >= TRES;
  const [paso, setPaso] = useState<Paso>('armar'), [hoja, setHoja] = useState(false);
  const n = i.def.bloques.length, real = tres && muestraPdf();
  const ir = (p: Paso) => { setPaso(p); caja.current?.scrollIntoView({ block: 'start' }); };
  const estado = i.plantilla ? `Plantilla «${i.plantilla.nombre}»${i.sucio ? ', con cambios sin guardar' : ''}` : n ? 'Borrador guardado en este equipo' : '';
  const pdf = (c?: string) => <Button tam="sm" className={cn('max-lg:h-11', c)} disabled={!n || !!d.ocupado} cargando={d.ocupado === 'pdf'} icono={<Download {...I} />} onClick={() => void d.bajar('pdf')}>Descargar PDF</Button>;
  const xls = (c?: string) => <Button variante="secundario" tam="sm" className={cn('max-lg:h-11', c)} disabled={!n || !!d.ocupado} cargando={d.ocupado === 'xlsx'} icono={<FileSpreadsheet {...I} />} onClick={() => void d.bajar('xlsx')}>Descargar Excel</Button>;
  const col = 'sticky top-[132px] h-[calc(100dvh-148px)] min-h-[420px]';

  return (
    <div ref={caja} className="flex min-w-0 scroll-mt-32 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <Link to={`${BASE_ESTADISTICAS}/pdfs`} className="-ml-1 flex min-h-11 items-center gap-0.5 text-[13px] font-semibold text-pri no-underline hover:underline lg:min-h-9"><ChevronLeft size={16} strokeWidth={TRAZO} aria-hidden />Informes en PDF</Link>
        <span className="min-w-0 flex-1 truncate text-[13px] text-tinta2 max-sm:order-last max-sm:basis-full lg:pl-2">{estado}</span>
        {n > 0 && <Button variante="fantasma" tam="sm" aria-label="Empezar de nuevo" title="Empezar de nuevo" className="max-sm:ml-auto max-lg:h-11 max-sm:w-11" icono={<RotateCcw {...I} />} onClick={async () => { if (!i.sucio || await confirmar({ titulo: '¿Empezar de nuevo?', texto: 'Se descarta el informe que estás armando. Las plantillas guardadas no cambian.', accion: 'Descartar', destructivo: true })) i.descartar(); }}><span className="max-sm:hidden">Empezar de nuevo</span></Button>}
        <Button variante="secundario" tam="sm" className={cn('max-lg:h-11', !n && 'max-sm:ml-auto')} icono={<FolderOpen {...I} />} onClick={() => setHoja(true)}>Plantillas</Button>
        {tres && <>{xls()}{pdf()}</>}
      </div>
      <p role="status" className="sr-only">{i.anuncio}</p>

      {ancho === 0 ? null : tres ? (
        <div className="grid grid-cols-[262px_minmax(0,1fr)_minmax(360px,400px)] rounded-[14px] border border-linea bg-surf">
          <section aria-label="Elegir estadísticas" className={cn(col, 'overflow-y-auto border-r border-linea p-4')}><Catalogo i={i} /></section>
          <section aria-label="Armar el informe" className="min-w-0 px-5 py-4"><Armado i={i} /></section>
          <section aria-label="Vista previa" className={cn(col, 'overflow-hidden rounded-r-[13px] border-l border-linea bg-surf2')}>{real ? <VistaPdf i={i} /> : <div className="h-full overflow-y-auto" tabIndex={0}><VistaPantalla i={i} /></div>}</section>
        </div>
      ) : (
        <>
          <Segmented<Paso> etiqueta="Pasos del informe" valor={paso} onCambio={ir} className="[&>button]:h-11" opciones={[{ valor: 'elegir', texto: 'Elegir' }, { valor: 'armar', texto: n ? `Armar (${n})` : 'Armar' }, { valor: 'ver', texto: 'Ver' }]} />
          <div className={cn('rounded-[14px] border border-linea bg-surf', paso === 'ver' ? 'overflow-hidden' : 'p-4')}>
            {paso === 'elegir' ? <Catalogo i={i} /> : paso === 'armar' ? <Armado i={i} alElegir={() => ir('elegir')} /> : <VistaPantalla i={i} />}
          </div>
          <div className="sticky bottom-[calc(var(--pz-nav-h)+8px)] z-10 flex flex-wrap gap-2 rounded-[14px] border border-linea bg-surf p-2 sombra max-lg:mb-4 [&>button]:flex-1">
            {paso === 'elegir' ? <Button tam="sm" className="h-11" onClick={() => ir('armar')}>{n ? `Seguir con ${n} ${n === 1 ? 'elemento' : 'elementos'}` : 'Volver al informe'}</Button>
              : paso === 'armar' ? <><Button variante={n ? 'secundario' : 'primario'} tam="sm" className="h-11" icono={<Plus {...I} />} onClick={() => ir('elegir')}>{n ? 'Agregar' : 'Elegir estadísticas'}</Button>{n > 0 && <Button tam="sm" className="h-11" onClick={() => ir('ver')}>Ver informe</Button>}</>
                : <><BotonAbrirPdf i={i} className="h-11 basis-[45%]" />{xls('basis-[45%]')}{pdf('basis-full')}</>}
          </div>
        </>
      )}
      <HojaPlantillas i={i} abierta={hoja} onCerrar={() => setHoja(false)} />
    </div>
  );
}
