import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, UserRoundSearch } from 'lucide-react';
import { useDirectorio } from '@/auth/sesion';
import { Avatar, Buscador, Button, Card, EmptyState, TRAZO, usePaginado } from '@/components/ui';
import { FichaPersona } from '@/features/admin/ficha/FichaPersona';
import { CATS, nombre } from '@/lib/estadisticas';
import { horasPorPersona, txtHoras } from '@/lib/horasHombre';
import { useEstadisticas } from '../contexto';
import { BASE_ESTADISTICAS as B } from '../Navegacion';
import { Hoja, Tramo } from '../piezas';

const sinTildes = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Elegir a quién ver: buscador y lista de todo el personal con sus horas del período. */
function Elegir() {
  const { F, datos } = useEstadisticas();
  const { fotoDe } = useDirectorio();
  const [q, setQ] = useState('');
  const gente = useMemo(() => {
    const h = new Map(horasPorPersona(F.partes, datos).map((x) => [x.c, x.total]));
    return Object.keys(datos.P).map((c) => ({ c, n: nombre(datos, c), cat: datos.P[c].cat, h: h.get(c) ?? 0 })).sort((a, b) => a.n.localeCompare(b.n, 'es'));
  }, [F, datos]);
  const t = sinTildes(q.trim()), lista = useMemo(() => (t ? gente.filter((p) => sinTildes(p.n + ' ' + p.c).includes(t)) : gente), [gente, t]);
  const { visibles, boton } = usePaginado(lista, 20, t);
  return (
    <Hoja>
      <Tramo titulo="Elige una persona" detalle="Verás sus horas hombre, partes y guardias del período.">
        <Buscador value={q} onChange={setQ} placeholder="Buscar por nombre o clave" etiqueta="Buscar persona" className="mb-2 max-w-[460px]" />
        <ul className="@[760px]:columns-2 @[760px]:gap-x-12">
          {visibles.map((p) => (
            <li key={p.c} className="break-inside-avoid">
              <Link to={`${B}/persona/${encodeURIComponent(p.c)}`} className="flex min-h-14 items-center gap-3 border-b border-linea/70 py-2 no-underline hover:bg-surf2">
                <Avatar nombre={p.n} clave={p.c} foto={fotoDe(p.c)} tam="sm" />
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.n}</span><span className="block text-[12px] text-tinta2">{p.c} · {CATS[p.cat] || p.cat}</span></span>
                <span className={p.h ? 'font-semibold tabular-nums' : 'text-tinta3'}>{p.h ? txtHoras(p.h) : 'Sin horas'}</span>
                <ChevronRight size={16} strokeWidth={TRAZO} aria-hidden className="text-tinta3" />
              </Link>
            </li>
          ))}
        </ul>
        {!lista.length ? <p className="py-6 text-center text-tinta2">Nadie coincide con esa búsqueda.</p> : <div className="mt-4 text-center">{boton}</div>}
      </Tramo>
    </Hoja>
  );
}

function Detalle({ clave }: { clave: string }) {
  const { datos, setOp } = useEstadisticas();
  const nav = useNavigate();
  useEffect(() => setOp({ persona: clave }), [clave, setOp]);
  const elegir = () => nav(`${B}/persona`);
  if (!datos.P[clave]) return <Card><EmptyState tipo="busqueda" titulo="No se encontró a esta persona" texto={`No hay nadie registrado con la clave ${clave}.`} accion={<Button onClick={elegir}>Elegir otra persona</Button>} /></Card>;
  return <FichaPersona clave={clave} nivel={3} accion={<Button variante="secundario" tam="sm" className="max-lg:h-11" onClick={elegir} icono={<UserRoundSearch size={16} strokeWidth={TRAZO} />}>Cambiar persona</Button>} />;
}

/** Por persona: elegir a quién ver y su ficha, la misma de Personal. La ruta incluye la clave. */
export default function Persona() {
  const { clave } = useParams();
  return clave ? <Detalle key={clave} clave={clave} /> : <Elegir />;
}
