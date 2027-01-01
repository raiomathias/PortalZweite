import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { UserRoundSearch } from 'lucide-react';
import { Button, Card, EmptyState, TRAZO } from '@/components/ui';
import { FichaPersona } from '@/features/admin/ficha/FichaPersona';
import { useEstadisticas } from '../contexto';
import { BASE_ESTADISTICAS as B } from '../Navegacion';

function Detalle({ clave }: { clave: string }) {
  const { datos, setOp } = useEstadisticas();
  const nav = useNavigate();
  useEffect(() => setOp({ persona: clave }), [clave, setOp]);
  const elegir = () => nav(`${B}/personas`);
  if (!datos.P[clave]) return <Card><EmptyState tipo="busqueda" titulo="No se encontró a esta persona" texto={`No hay nadie registrado con la clave ${clave}.`} accion={<Button onClick={elegir}>Elegir otra persona</Button>} /></Card>;
  return <FichaPersona clave={clave} nivel={3} accion={<Button variante="secundario" tam="sm" className="max-lg:h-11" onClick={elegir} icono={<UserRoundSearch size={16} strokeWidth={TRAZO} />}>Cambiar persona</Button>} />;
}

/** La ficha de una persona, la misma de Personal. Se llega tocando su nombre en cualquier lista. */
export default function Persona() {
  const { clave = '' } = useParams();
  return <Detalle key={clave} clave={clave} />;
}
