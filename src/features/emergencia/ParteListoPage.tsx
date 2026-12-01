import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ExternalLink, FileText, House, LogOut, RefreshCw, TriangleAlert } from 'lucide-react';
import * as api from '@/api';
import { useSesion } from '@/auth/sesion';
import { Pagina } from '@/components/layout/Pagina';
import { Aviso, Button, Card, TRAZO, useToast } from '@/components/ui';
import { CascoCheck, Confeti } from '@/illustrations';
import { fFecha } from '@/lib/fechas';
import { plural } from '@/lib/formato';
import { guardarResultado, leerResultado, type ResultadoParte } from './modelo';

const esResultado = (x: unknown): x is ResultadoParte => !!x && typeof (x as ResultadoParte).id === 'number' && typeof (x as ResultadoParte).codigo === 'string';

export default function ParteListoPage() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { salir } = useSesion();
  // El estado de navegación manda; sessionStorage es el respaldo si se recarga la página.
  const [r, setR] = useState<ResultadoParte | null>(() => (esResultado(state) ? state : leerResultado()));
  const [reintentando, setReintentando] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  if (!r) return <Navigate to="/" replace />;
  const res = r.resumen;

  const reintentar = async () => {
    if (reintentando) return;
    setReintentando(true);
    let nuevo: ResultadoParte;
    try { nuevo = { ...r, pdfUrl: (await api.generarYRegistrarPdf(r.id)).pdfUrl, error: null }; toast.ok('PDF generado y guardado en Drive.'); }
    catch (e) { nuevo = { ...r, pdfUrl: null, error: e instanceof Error ? e.message : String(e) }; toast.error('El PDF volvió a fallar. El parte sigue guardado.'); }
    guardarResultado(nuevo); setR(nuevo); setReintentando(false);
  };
  const cerrarSesion = async () => {
    setSaliendo(true);
    guardarResultado(null);
    await salir();
    navigate('/ingreso', { replace: true });
  };

  return (
    <Pagina titulo="Parte registrado" sinNav formulario>
      <div className="relative flex flex-col items-center gap-1.5 pt-2 text-center">
        <Confeti />
        <CascoCheck />
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: 0.15, ease: 'easeOut' }}>
          <h2 className="titulo text-[26px] leading-tight" aria-live="polite">Parte {r.codigo} registrado</h2>
          {res && (
            <p className="mt-1 text-tinta2">
              {[res.tipoActo, res.direccion].filter(Boolean).join(' · ')}
              <span className="block tabular-nums">{res.fecha ? fFecha(res.fecha) : ''}{res.horaInicio ? ` · ${res.horaInicio}–${res.horaTermino}` : ''} · {plural(res.asistentes, 'asistente', 'asistentes')}</span>
            </p>
          )}
        </motion.div>
      </div>

      {r.pdfUrl ? (
        <Card className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-pri-soft text-pri-ink"><FileText size={20} strokeWidth={TRAZO} /></span>
          <div className="min-w-0 flex-1"><b className="block">PDF del parte</b><span className="text-[12.5px] text-tinta2">Guardado en Drive · formato oficial</span></div>
          <a href={r.pdfUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[10px] border border-linea bg-surf px-3.5 text-[13.5px] font-semibold text-pri no-underline hover:bg-surf2">
            <ExternalLink size={16} strokeWidth={TRAZO} />Abrir<span className="sr-only"> el PDF del parte {r.codigo} en una pestaña nueva</span>
          </a>
        </Card>
      ) : (
        <Card role="alert" className="flex flex-col gap-3 border-rojo-600/60">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-peligro-soft text-peligro"><TriangleAlert size={20} strokeWidth={TRAZO} /></span>
            <div className="min-w-0 flex-1">
              <b className="block">No se pudo generar el PDF</b>
              <span className="text-[13.5px] text-tinta2">El parte quedó guardado. Puedes reintentar ahora o avisar a un administrador para que lo genere.</span>
              {r.error && <span className="mt-1 block text-[12.5px] text-tinta3 [overflow-wrap:anywhere]">Detalle: {r.error}</span>}
            </div>
          </div>
          <Button variante="secundario" cargando={reintentando} icono={<RefreshCw size={17} strokeWidth={TRAZO} />} onClick={() => void reintentar()}>{reintentando ? 'Generando el PDF…' : 'Reintentar'}</Button>
        </Card>
      )}

      <Aviso icono="candado" titulo="Cierra tu sesión antes de dejar este equipo">Si la dejas abierta, otra persona podría registrar partes o guardias a tu nombre y esas acciones se te atribuirían a ti. Cerrar sesión es responsabilidad de cada voluntario, sobre todo en equipos compartidos.</Aviso>

      <div className="flex flex-col gap-2.5">
        <Button bloque cargando={saliendo} icono={<LogOut size={18} strokeWidth={TRAZO} />} onClick={() => void cerrarSesion()}>Cerrar sesión</Button>
        <Link to="/" replace onClick={() => guardarResultado(null)} className="inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-linea bg-surf font-semibold text-pri no-underline hover:bg-surf2">
          <House size={18} strokeWidth={TRAZO} />Volver al inicio
        </Link>
      </div>
    </Pagina>
  );
}
