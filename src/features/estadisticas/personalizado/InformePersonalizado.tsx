import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, Download, FilePlus2, FileSpreadsheet, FolderOpen, Plus, Settings2, X } from 'lucide-react';
import { Aviso, Button, IconButton, Sheet, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { cn } from '@/lib/formato';
import { MAX_BLOQUES, textoPeriodo } from '@/lib/informe/definicion';
import { useEstadisticas } from '../contexto';
import { descargarBlob } from '../Informe';
import { BASE_ESTADISTICAS } from '../Navegacion';
import { Agregar } from './Agregar';
import { nombreBloque, useInforme, type InformeEnCurso } from './estado';
import { archivoDe, excelDe, pdfDe } from './generar';
import { alVer, Hoja } from './Hoja';
import { Indice, PanelInforme, PanelSeccion } from './Panel';
import { HojaPlantillas, Inicio } from './Plantillas';
import { BotonAbrirPdf, useAncho } from './Vista';

const I = { size: 16, strokeWidth: TRAZO, 'aria-hidden': true };
/** Desde este ancho caben la hoja y el panel; con menos, el panel sube desde abajo. */
const DOS = 820;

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

/** Hasta dónde llegan las pestañas fijas del panel, que ocupan una o dos filas según el ancho. */
function useTope(): number {
  const [t, setT] = useState(120);
  useEffect(() => {
    const n = document.querySelector<HTMLElement>('[data-cabecera]'); if (!n) return;
    const o = new ResizeObserver(() => setT(56 + n.offsetHeight)); o.observe(n); return () => o.disconnect();
  }, []);
  return t;
}

/**
 * Informe personalizado: se parte de un informe listo, una plantilla o una hoja en blanco, y se trabaja sobre la hoja misma.
 * Al tocar una parte, el panel muestra solo sus opciones; sin nada elegido, las de todo el informe.
 */
export default function InformePersonalizado() {
  const i = useInforme(), d = useDescargas(i), confirmar = useConfirmar();
  const caja = useRef<HTMLDivElement>(null), ancho = useAncho(caja), dos = ancho >= DOS;
  const [plantillas, setPlantillas] = useState(false), [ajustes, setAjustes] = useState(false), [pos, setPos] = useState<number | null>(null), [blanco, setBlanco] = useState(false);
  const n = i.def.bloques.length, armando = n > 0 || !!i.quitado || blanco, b = i.def.bloques.find((x) => x.id === i.abierto);
  const elegir = (id: string | null) => { i.setAbierto(id); setAjustes(id == null && !dos); };
  // Al pasar del inicio a la hoja, los botones de arriba quedan a la vista, debajo de las pestañas del panel (una o dos filas).
  const tope = useTope();
  const antes = useRef(armando);
  useEffect(() => { if (armando && !antes.current) caja.current?.scrollIntoView({ block: 'start' }); antes.current = armando; }, [armando]);

  const cab = 'max-lg:h-11';
  if (!armando) return <div ref={caja}><Atras /><Inicio i={i} onBlanco={() => setBlanco(true)} /></div>;
  return (
    <div ref={caja} className="flex min-w-0 flex-col gap-3" style={{ scrollMarginTop: tope + 12 }}>
      <div className="flex flex-wrap items-center gap-2">
        <Button variante="fantasma" tam="sm" className={cn(cab, '-ml-2.5')} icono={<FilePlus2 {...I} />} onClick={async () => { if (!i.sucio || await confirmar({ titulo: '¿Empezar otro informe?', texto: 'Se descarta el que estás armando. Las plantillas guardadas no cambian.', accion: 'Descartar', destructivo: true })) { i.descartar(); setBlanco(false); } }}>Empezar otro</Button>
        <span className="min-w-0 flex-1 truncate text-[13px] text-tinta2 max-sm:order-last max-sm:basis-full">{i.plantilla ? `Plantilla «${i.plantilla.nombre}»${i.sucio ? ', con cambios sin guardar' : ''}` : n ? 'Se guarda solo en este equipo' : ''}</span>
        <Button variante="secundario" tam="sm" className={cn(cab, 'max-sm:ml-auto')} icono={<FolderOpen {...I} />} onClick={() => setPlantillas(true)}>Plantillas</Button>
        {dos && <Button variante="secundario" tam="sm" className={cab} disabled={!n || !!d.ocupado} cargando={d.ocupado === 'xlsx'} icono={<FileSpreadsheet {...I} />} onClick={() => void d.bajar('xlsx')}>Descargar Excel</Button>}
        {dos && <Button tam="sm" className={cab} disabled={!n || !!d.ocupado} cargando={d.ocupado === 'pdf'} icono={<Download {...I} />} onClick={() => void d.bajar('pdf')}>Descargar PDF</Button>}
      </div>
      <p role="status" className="sr-only">{i.anuncio}</p>
      {i.avisos.length > 0 && (
        <div className="flex items-start gap-1 rounded-xl bg-aviso-soft text-aviso"><Aviso tono="aviso" titulo="Se abrió con cambios" className="flex-1"><ul>{i.avisos.map((a) => <li key={a}>{a}</li>)}</ul></Aviso><IconButton etiqueta="Cerrar el aviso" className="text-aviso" onClick={() => i.setAvisos([])}><X size={17} strokeWidth={TRAZO} aria-hidden /></IconButton></div>
      )}
      {i.lleno && <p className="text-[13px] text-aviso">Llegaste al máximo de {MAX_BLOQUES} elementos.</p>}
      {ancho > 0 && !dos && (
        <button type="button" onClick={() => elegir(null)} className="flex min-h-12 items-center gap-2.5 rounded-[12px] border border-linea bg-surf px-3.5 py-2 text-left"><Settings2 size={18} strokeWidth={TRAZO} aria-hidden className="shrink-0 text-pri" /><span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">Título, período y orden</span><span className="block truncate text-[12.5px] text-tinta2">{textoPeriodo(i.def.periodo)}</span></span></button>
      )}

      {ancho > 0 && (
        <div className={cn(dos && 'grid grid-cols-[minmax(0,1fr)_320px] items-start gap-5')}>
          <div className="min-w-0">
            <Hoja i={i} elegido={i.abierto} onElegir={elegir} onAgregar={setPos} />
            {n > 0 && <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[13px] text-tinta2"><span>El PDF lleva este contenido repartido en páginas tamaño oficio.</span>{dos && <BotonAbrirPdf i={i} className={cab} />}</div>}
          </div>
          {dos && (
            <aside aria-label="Opciones" style={{ top: tope + 12, maxHeight: `calc(100dvh - ${tope + 28}px)` }} className="sticky flex flex-col overflow-y-auto rounded-[14px] border border-linea bg-surf px-4 pt-3 pb-4">
              {b ? (
                <>
                  <button type="button" onClick={() => elegir(null)} className="-ml-1 flex min-h-9 items-center gap-0.5 self-start text-[13px] font-semibold text-pri hover:underline max-lg:min-h-11"><ChevronLeft {...I} />Todo el informe</button>
                  <h3 className="titulo mb-3 text-[19px] leading-tight">{nombreBloque(b)}</h3>
                  <PanelSeccion key={b.id} b={b} i={i} />
                </>
              ) : <div className="flex flex-col gap-5"><div><h3 className="titulo mb-3 pt-1 text-[19px] leading-tight">Todo el informe</h3><PanelInforme i={i} /></div><Indice i={i} onIr={(id) => { i.setAbierto(id); alVer(id); }} /><Button variante="secundario" tam="sm" className={cab} disabled={i.lleno} icono={<Plus {...I} />} onClick={() => setPos(n)}>Agregar al final</Button></div>}
            </aside>
          )}
        </div>
      )}
      {ancho > 0 && !dos && (
        <>
          <div className="sticky bottom-[calc(var(--pz-nav-h)+8px)] z-10 flex gap-2 rounded-[14px] border border-linea bg-surf p-2 sombra max-lg:mb-4 [&>button]:h-11 [&>button]:flex-1 [&>button]:px-2">
            <Button variante="secundario" tam="sm" disabled={i.lleno} icono={<Plus {...I} />} onClick={() => setPos(n)}>Agregar</Button>
            <Button variante="secundario" tam="sm" aria-label="Descargar Excel" disabled={!n || !!d.ocupado} cargando={d.ocupado === 'xlsx'} icono={<FileSpreadsheet {...I} />} onClick={() => void d.bajar('xlsx')}>Excel</Button>
            <Button tam="sm" aria-label="Descargar PDF" disabled={!n || !!d.ocupado} cargando={d.ocupado === 'pdf'} icono={<Download {...I} />} onClick={() => void d.bajar('pdf')}>PDF</Button>
          </div>
          <Sheet abierto={!!b} onCerrar={() => i.setAbierto(null)} titulo={b ? nombreBloque(b) : ''} pie={<Button onClick={() => i.setAbierto(null)}>Listo</Button>}>{b && <PanelSeccion key={b.id} b={b} i={i} />}</Sheet>
          <Sheet abierto={ajustes} onCerrar={() => setAjustes(false)} titulo="Todo el informe" pie={<Button onClick={() => setAjustes(false)}>Listo</Button>}><PanelInforme i={i} /><Indice i={i} onIr={(id) => { setAjustes(false); setTimeout(() => alVer(id), 320); }} /></Sheet>
        </>
      )}
      <Agregar i={i} pos={pos} onCerrar={() => setPos(null)} />
      <HojaPlantillas i={i} abierta={plantillas} onCerrar={() => setPlantillas(false)} />
    </div>
  );
}
const Atras = () => <Link to={`${BASE_ESTADISTICAS}/pdfs`} className="-ml-1 inline-flex min-h-11 items-center gap-0.5 text-[13px] font-semibold text-pri no-underline hover:underline lg:min-h-9"><ChevronLeft size={16} strokeWidth={TRAZO} aria-hidden />Informes en PDF</Link>;
