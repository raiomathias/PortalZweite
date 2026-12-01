import { useEffect, useState } from 'react';
import { CloudUpload, Download, ExternalLink, FileText } from 'lucide-react';
import * as api from '@/api';
import { Aviso, Button, ErrorState, Sheet, Skeleton, TRAZO } from '@/components/ui';
import { useEsEscritorio } from '@/lib/hooks';
import { msgError } from '../comunes';
import { nombreArchivoPdf } from './modelo';

interface Listo { url: string; nombre: string; titulo: string }

/**
 * Visor del parte en PDF: pide `pd_payload_pdf`, genera el PDF oficial en el navegador y lo muestra con descarga.
 * `onDrive` (solo Administrador de sistema) guarda una copia en Drive.
 */
export function VisorPdf({ id, onCerrar, onDrive, guardandoDrive }: { id: number | null; onCerrar: () => void; onDrive?: () => void; guardandoDrive?: boolean }) {
  const esc = useEsEscritorio();
  const [pdf, setPdf] = useState<Listo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    if (id == null) return;
    let vigente = true, url: string | null = null;
    setPdf(null); setError(null);
    (async () => {
      try {
        const payload = await api.pdPayloadPdf(id);
        if (!payload) throw new Error('No se recibieron los datos del parte.');
        const { generarPdfParte } = await import('@/lib/pdf/parte');
        const blob = await generarPdfParte(payload);
        if (!vigente) return;
        url = URL.createObjectURL(blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' }));
        setPdf({ url, nombre: nombreArchivoPdf(payload), titulo: `Parte ${payload.idParte || '#' + id}` });
      } catch (e) { if (vigente) setError(msgError(e)); }
    })();
    return () => { vigente = false; if (url) URL.revokeObjectURL(url); };
  }, [id, intento]);

  const descargar = () => {
    if (!pdf) return;
    const a = document.createElement('a'); a.href = pdf.url; a.download = pdf.nombre;
    document.body.appendChild(a); a.click(); a.remove();
  };
  const abrir = () => { if (pdf) window.open(pdf.url, '_blank', 'noopener'); };

  return (
    <Sheet abierto={id != null} onCerrar={onCerrar} ancho="xl" completa titulo={pdf?.titulo ?? 'Parte en PDF'}
      descripcion="Se genera con los datos guardados del parte. Si cambiaste algo en el editor, guárdalo y vuelve a abrir esta vista."
      pie={<>
        <Button onClick={descargar} disabled={!pdf} icono={<Download size={18} strokeWidth={TRAZO} />}>Descargar</Button>
        {esc && <Button variante="secundario" onClick={abrir} disabled={!pdf} icono={<ExternalLink size={18} strokeWidth={TRAZO} />}>Abrir en pestaña nueva</Button>}
        {onDrive && <Button variante="secundario" onClick={onDrive} disabled={!pdf} cargando={guardandoDrive} icono={<CloudUpload size={18} strokeWidth={TRAZO} />}>{esc ? 'Guardar copia en Drive' : 'A Drive'}</Button>}
      </>}>
      {error ? <ErrorState titulo="No se pudo generar el PDF" error={error} onReintentar={() => setIntento((n) => n + 1)} />
        : !pdf ? <div aria-busy className="flex flex-col gap-3"><span className="sr-only">Generando PDF…</span><Skeleton className="h-[52vh] rounded-[14px]" /></div>
        : esc ? <iframe title={pdf.titulo} src={pdf.url} className="h-[62vh] min-h-[360px] w-full shrink-0 rounded-[12px] border border-linea bg-surf2" />
        : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center">
            <span className="grid size-[72px] place-items-center rounded-2xl bg-pri-soft text-pri-ink"><FileText size={34} strokeWidth={TRAZO} /></span>
            <div><h3 className="titulo text-[19px]">El PDF está listo</h3><p className="text-[12.5px] [overflow-wrap:anywhere] text-tinta2">{pdf.nombre}</p></div>
            <Button onClick={abrir} icono={<ExternalLink size={18} strokeWidth={TRAZO} />}>Abrir el PDF</Button>
            <Aviso tono="info" className="text-left">En el celular el PDF se abre en el visor del equipo. También puedes descargarlo con el botón de abajo.</Aviso>
          </div>
        )}
    </Sheet>
  );
}
