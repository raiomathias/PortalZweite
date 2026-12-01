import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Eye, FileText, House, LogOut } from 'lucide-react';
import { useSesion } from '@/auth/sesion';
import { Pagina } from '@/components/layout/Pagina';
import { Aviso, Button, Card, TRAZO } from '@/components/ui';
import { VisorPdf } from '@/features/admin/emergencias/VisorPdf';
import { CascoCheck, Confeti } from '@/illustrations';
import { fFecha } from '@/lib/fechas';
import { plural } from '@/lib/formato';
import { guardarResultado, leerResultado, type ResultadoParte } from './modelo';

const esResultado = (x: unknown): x is ResultadoParte => !!x && typeof (x as ResultadoParte).id === 'number' && typeof (x as ResultadoParte).codigo === 'string';

export default function ParteListoPage() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const { salir } = useSesion();
  // El estado de navegación manda; sessionStorage es el respaldo si se recarga la página.
  const [r] = useState<ResultadoParte | null>(() => (esResultado(state) ? state : leerResultado()));
  const [visor, setVisor] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  if (!r) return <Navigate to="/" replace />;
  const res = r.resumen;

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

      <Card className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-pri-soft text-pri-ink"><FileText size={20} strokeWidth={TRAZO} /></span>
        <div className="min-w-0 flex-1"><b className="block">PDF del parte</b><span className="text-[12.5px] text-tinta2">Formato oficial · se genera con los datos guardados</span></div>
        <Button variante="secundario" className="shrink-0" icono={<Eye size={16} strokeWidth={TRAZO} />} onClick={() => setVisor(true)}>
          Ver<span className="sr-only"> el PDF del parte {r.codigo}</span>
        </Button>
      </Card>
      <VisorPdf id={visor ? r.id : null} onCerrar={() => setVisor(false)} />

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
