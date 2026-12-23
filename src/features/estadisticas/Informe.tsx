import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Aviso, Button, FechaInput, Field, Input, Sheet, TRAZO, useToast } from '@/components/ui';
import { nombre } from '@/lib/estadisticas';
import { fechaHoyTexto, fechasInforme, nombreArchivoInforme, validarInforme } from '@/lib/pdf/informe';
import { useEstadisticas } from './contexto';

export function descargarBlob(blob: Blob, archivo: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = archivo;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Informe de Ayudantía en PDF: solo partes reales del período elegido, con el formato oficial de la Compañía. */
export function DialogoInforme({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const { datos, ctx, hoy } = useEstadisticas();
  const toast = useToast();
  const [desde, setDesde] = useState(''); const [hasta, setHasta] = useState('');
  const [fechaTexto, setFechaTexto] = useState(''); const [titulo, setTitulo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [generando, setGenerando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const r = fechasInforme(datos.partes, ctx.f, hoy);
    setDesde(r.desde); setHasta(r.hasta); setFechaTexto(fechaHoyTexto()); setTitulo(''); setError(null);
  }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps

  const generar = async () => {
    const e = validarInforme(datos.partes, desde, hasta);
    if (e) { setError(e); return; }
    setError(null); setGenerando(true);
    try {
      const { generarInformePdf } = await import('@/lib/pdf/informe');
      const blob = await generarInformePdf(datos.partes, (c) => nombre(datos, c), { desde, hasta, titulo, fechaTexto });
      descargarBlob(blob, nombreArchivoInforme(desde, hasta));
      toast.ok('Informe generado. Revisa tus descargas.');
      onCerrar();
    } catch (err) {
      console.error(err);
      setError('No se pudo generar el PDF: ' + (err instanceof Error ? err.message : String(err)));
    } finally { setGenerando(false); }
  };

  return (
    <Sheet abierto={abierto} onCerrar={onCerrar} titulo="Informe de Ayudantía en PDF"
      descripcion="Incluye solo partes reales del período elegido, con el formato oficial de la Compañía. No depende de los demás filtros."
      pie={<><Button variante="secundario" onClick={onCerrar} disabled={generando}>Cancelar</Button><Button onClick={generar} cargando={generando} icono={<Download size={18} strokeWidth={TRAZO} />}>{generando ? 'Generando' : 'Generar y descargar'}</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field etiqueta="Desde" htmlFor="inf-desde"><FechaInput id="inf-desde" value={desde} onChange={setDesde} /></Field>
        <Field etiqueta="Hasta" htmlFor="inf-hasta"><FechaInput id="inf-hasta" value={hasta} onChange={setHasta} /></Field>
      </div>
      <Field etiqueta="Fecha que aparece en el informe" htmlFor="inf-fecha"><Input id="inf-fecha" value={fechaTexto} onChange={(e) => setFechaTexto(e.target.value)} /></Field>
      <Field etiqueta="Título" htmlFor="inf-titulo" opcional ayuda="Déjalo vacío para usar el automático.">
        <Input id="inf-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Informe Ayudantía periodo …" />
      </Field>
      {error && <Aviso tono="peligro">{error}</Aviso>}
    </Sheet>
  );
}
