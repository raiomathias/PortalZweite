import { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText } from 'lucide-react';
import * as api from '@/api';
import { Aviso, Button, ErrorState, Sheet, Skeleton, TRAZO } from '@/components/ui';
import { useEsEscritorio } from '@/lib/hooks';
import { descargarBlob } from './Informe';

interface Listo { blob: Blob; url: string; archivo: string; titulo: string }

/**
 * PDF oficial del parte, de solo lectura: se genera en el navegador con los datos guardados (`pd_payload_pdf`),
 * igual que en la versión anterior. Aquí no se puede guardar en Drive ni regenerar.
 */
export function VisorParte({ id, onCerrar }: { id: number | null; onCerrar: () => void }) {
  const esc = useEsEscritorio();
  const [pdf, setPdf] = useState<Listo | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    if (id == null) return;
    let vigente = true, url: string | null = null;
    setPdf(null); setError(null);
    (async () => {
      try {
        const payload = await api.pdPayloadPdf(id);
        if (!payload) throw new Error('No se recibieron los datos del parte.');
        const { generarPdfParte, nombreArchivoParte } = await import('@/lib/pdf/parte');
        const crudo = await generarPdfParte(payload);
        if (!vigente) return;
        const blob = crudo.type === 'application/pdf' ? crudo : new Blob([crudo], { type: 'application/pdf' });
        url = URL.createObjectURL(blob);
        setPdf({ blob, url, archivo: nombreArchivoParte(payload), titulo: `Parte ${payload.idParte || '#' + id}` });
      } catch (e) { if (vigente) setError(e instanceof Error ? e : new Error('No se pudo generar el PDF.')); }
    })();
    return () => { vigente = false; if (url) URL.revokeObjectURL(url); };
  }, [id, intento]);

  const abrir = () => { if (pdf) window.open(pdf.url, '_blank', 'noopener'); };
  return (
    <Sheet abierto={id != null} onCerrar={onCerrar} ancho="xl" titulo={pdf?.titulo ?? 'Parte en PDF'} descripcion="Solo lectura. Se genera con los datos guardados del parte."
      pie={<>
        <Button onClick={() => pdf && descargarBlob(pdf.blob, pdf.archivo)} disabled={!pdf} icono={<Download size={18} strokeWidth={TRAZO} />}>Descargar PDF</Button>
        {esc && <Button variante="secundario" onClick={abrir} disabled={!pdf} icono={<ExternalLink size={18} strokeWidth={TRAZO} />}>Abrir en pestaña nueva</Button>}
      </>}>
      {error ? <ErrorState titulo="No se pudo generar el PDF" error={error} onReintentar={() => setIntento((n) => n + 1)} />
        : !pdf ? <div aria-busy className="flex flex-col gap-3"><span className="sr-only">Generando PDF…</span><Skeleton className="h-[46vh] rounded-[14px]" /></div>
        : esc ? <iframe title={pdf.titulo} src={pdf.url} className="h-[62vh] min-h-[360px] w-full shrink-0 rounded-[12px] border border-linea bg-surf2" />
        : (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <span className="grid size-[72px] place-items-center rounded-2xl bg-pri-soft text-pri-ink"><FileText size={34} strokeWidth={TRAZO} /></span>
            <div><h3 className="titulo text-[19px]">El PDF está listo</h3><p className="text-[12.5px] [overflow-wrap:anywhere] text-tinta2">{pdf.archivo}</p></div>
            <Button variante="secundario" onClick={abrir} icono={<ExternalLink size={18} strokeWidth={TRAZO} />}>Abrir el PDF</Button>
            <Aviso tono="info" className="text-left">En el celular el PDF se abre en el visor del equipo. También puedes descargarlo con el botón de abajo.</Aviso>
          </div>
        )}
    </Sheet>
  );
}
