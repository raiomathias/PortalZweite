import { useEffect, useState } from 'react';
import { Download, Plus, X } from 'lucide-react';
import { Aviso, Button, Field, IconButton, Input, Marca, Sheet, TRAZO, useToast } from '@/components/ui';
import { descargarBlob } from '@/features/estadisticas/Informe';
import { nombre, type DatosStats, type Filtrado } from '@/lib/estadisticas';
import { fFecha } from '@/lib/fechas';
import { fechaHoyTexto } from '@/lib/pdf/informe';
import { SECCIONES_FICHA, type SeccionesFicha } from '@/lib/fichaPersona';

const FIRMAS = ['Ayudante', 'Capitán'];
const TODAS: SeccionesFicha = { resumen: true, horas: true, comparacion: true, partes: true, guardias: true, registros: true };

/** PDF de la ficha individual con la hoja oficial: se eligen las secciones antes de generarlo. */
export function DialogoPdfFicha({ abierto, onCerrar, datos, F, clave, rango, conRegistros }: {
  abierto: boolean; onCerrar: () => void; datos: DatosStats; F: Filtrado; clave: string; rango: { desde: string; hasta: string }; conRegistros: boolean;
}) {
  const toast = useToast();
  const [sec, setSec] = useState<SeccionesFicha>(TODAS);
  const [fechaTexto, setFechaTexto] = useState('');
  const [titulo, setTitulo] = useState('');
  const [firmas, setFirmas] = useState<string[]>(FIRMAS);
  const [error, setError] = useState<string | null>(null);
  const [generando, setGenerando] = useState(false);
  useEffect(() => {
    if (!abierto) return;
    setSec({ ...TODAS, registros: conRegistros }); setFechaTexto(fechaHoyTexto()); setTitulo(''); setFirmas(FIRMAS); setError(null);
  }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps

  const generar = async () => {
    if (!Object.values(sec).some(Boolean)) { setError('Elige al menos una sección.'); return; }
    setError(null); setGenerando(true);
    try {
      const [{ cargarLibs }, R] = await Promise.all([import('@/lib/pdf/hoja'), import('@/lib/pdf/reportes')]);
      const doc = R.pdfFichaPersona(await cargarLibs(), datos, F, clave, { ...rango, fechaTexto: fechaTexto.trim() || fechaHoyTexto(), titulo, firmas }, sec);
      descargarBlob(doc.output('blob'), R.nombreArchivo('Ficha ' + nombre(datos, clave), rango.desde, rango.hasta));
      toast.ok('PDF generado. Revisa tus descargas.');
      onCerrar();
    } catch (e) {
      console.error(e);
      setError('No se pudo generar el PDF: ' + (e instanceof Error ? e.message : String(e)));
    } finally { setGenerando(false); }
  };

  return (
    <Sheet abierto={abierto} onCerrar={onCerrar} titulo="Ficha en PDF" descripcion={`${nombre(datos, clave)} · del ${fFecha(rango.desde)} al ${fFecha(rango.hasta)}. Usa el período elegido y solo partes reales, sin los demás filtros.`}
      pie={<><Button variante="secundario" onClick={onCerrar} disabled={generando}>Cancelar</Button><Button onClick={generar} cargando={generando} icono={<Download size={18} strokeWidth={TRAZO} />}>{generando ? 'Generando' : 'Generar y descargar'}</Button></>}>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-[13px] font-semibold text-tinta2">Secciones a incluir</legend>
        {SECCIONES_FICHA.map((s) => {
          const bloqueada = s.k === 'registros' && !conRegistros;
          return (
            <button key={s.k} type="button" role="checkbox" aria-checked={sec[s.k]} disabled={bloqueada} onClick={() => setSec((x) => ({ ...x, [s.k]: !x[s.k] }))}
              className="flex min-h-11 items-start gap-3 rounded-[12px] px-2 py-2 text-left hover:bg-surf2 disabled:opacity-50">
              <Marca activa={sec[s.k]} className="mt-0.5" />
              <span className="min-w-0 flex-1"><b className="block text-[14px] font-semibold">{s.t}</b><span className="text-[12.5px] text-tinta2">{bloqueada ? 'Requiere aplicar sql/ficha_persona.sql en Supabase.' : s.d}</span></span>
            </button>
          );
        })}
      </fieldset>
      <Field etiqueta="Fecha que aparece en el informe" htmlFor="fpdf-fecha"><Input id="fpdf-fecha" value={fechaTexto} onChange={(e) => setFechaTexto(e.target.value)} /></Field>
      <Field etiqueta="Título" htmlFor="fpdf-titulo" opcional ayuda="Déjalo vacío para usar el automático."><Input id="fpdf-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} /></Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-[13px] font-semibold text-tinta2">Firmas al final <span className="font-normal text-tinta3">(hasta 3; quítalas todas para no incluir firmas)</span></legend>
        {firmas.map((fi, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input aria-label={`Firma ${i + 1}`} value={fi} onChange={(e) => setFirmas((l) => l.map((x, j) => (j === i ? e.target.value : x)))} placeholder="Cargo" />
            <IconButton etiqueta={`Quitar la firma ${i + 1}`} onClick={() => setFirmas((l) => l.filter((_, j) => j !== i))}><X size={20} strokeWidth={TRAZO} /></IconButton>
          </div>
        ))}
        {firmas.length < 3 && <Button variante="fantasma" tam="sm" className="self-start" icono={<Plus size={16} strokeWidth={TRAZO} />} onClick={() => setFirmas((l) => [...l, ''])}>Agregar firma</Button>}
      </fieldset>
      {error && <Aviso tono="peligro">{error}</Aviso>}
    </Sheet>
  );
}
